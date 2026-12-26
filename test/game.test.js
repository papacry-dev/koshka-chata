import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game, GameError } from '../src/game.js';
import { config, HOUR, DAY, prevWeekKey, prevMonthKey, weekKey } from '../src/config.js';
import { LIMITS, ITEMS } from '../public/shared.js';

function setup() {
  const sent = [];
  const edits = [];
  let mid = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts = {}) => { sent.push({ chat, text, opts }); opts.onSent?.(++mid, chat); },
    edit: (chat, messageId, text) => edits.push({ chat, messageId, text }),
    react: () => {},
  });
  const mk = (chatId, title = `Чат ${chatId}`) => {
    game.upsertChat(chatId, title);
    game.touchMember(chatId, { id: 1, first_name: 'Маша' });
    game.touchMember(chatId, { id: 2, first_name: 'Дима' });
    game.createPet(chatId, 1, { name: 'Пельмень', look: { fur: '#f39a4c' } });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chatId, i);
    return game.getPet(chatId);
  };
  return { game, sent, edits, mk };
}

test('egg hatches only after enough distinct warmers', () => {
  const { game } = setup();
  game.upsertChat(-1, 'A');
  game.createPet(-1, 1, { random: true });
  assert.equal(game.warmEgg(-1, 1).hatched, config.hatchWarmers === 1);
  assert.throws(() => game.warmEgg(-1, 1), GameError);
  if (config.hatchWarmers === 2) assert.equal(game.warmEgg(-1, 2).hatched, true);
  assert.equal(game.getPet(-1).status, 'alive');
});

test('one pet per chat; per-user daily limits apply', () => {
  const { game, mk } = setup();
  mk(-1);
  assert.throws(() => game.createPet(-1, 1, {}), /уже есть/);
  for (let i = 0; i < LIMITS.play; i++) game.act(-1, 1, 'play');
  assert.throws(() => game.act(-1, 1, 'play'), /лимит/);
  game.act(-1, 2, 'play'); // another member still can
});

test('neglected pet gets sick, then leaves; chat can start over', () => {
  const { game, sent, mk } = setup();
  const pet = mk(-1);
  const t0 = Date.now();
  game.getPet(-1, t0 + 24 * HOUR);
  assert.ok(game.loadPet(-1), 'a day without care is not fatal');
  let h = 24;
  while (game.loadPet(-1) && h < 6 * 24) game.getPet(-1, t0 + ++h * HOUR); // somebody opens the app every hour, nobody cares
  assert.ok(sent.some((m) => /заболел/.test(m.text)), 'the chat is warned first');
  assert.equal(game.loadPet(-1), null);
  assert.ok(h >= 36 && h <= 72, `full neglect takes ~2–3 days, took ${h}h`);
  assert.ok(sent.some((m) => /ушла|ушёл/.test(m.text)));
  game.createPet(-1, 1, { random: true });
  assert.notEqual(game.loadPet(-1).id, pet.id);
});

test('mini-game score goes to tournament; weekly results pay prizes', () => {
  const { game, mk } = setup();
  mk(-1, 'Альфа'); mk(-2, 'Бета');
  const db = game.db;
  const wk = prevWeekKey();
  db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)').run(wk, -1, 1, 'catch', 500);
  db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)').run(wk, -2, 1, 'catch', 300);
  const before = game.getPet(-1).coins;
  game.finalizeWeekIfNeeded();
  game.finalizeWeekIfNeeded(); // idempotent
  assert.equal(game.getPet(-1).coins, before + 300);
  assert.equal(db.prepare('SELECT rank FROM week_results WHERE chat_id = -2').get().rank, 2);

  db.prepare('UPDATE pets SET hatched_at = ? WHERE chat_id = -1').run(Date.now() - 11 * DAY);
  const { sid } = game.startGame(-1, 1, 'power');
  db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 20e3, sid);
  const r = game.finishGame(1, sid, 999999);
  assert.ok(r.score <= 2000, 'score capped by play time');
  assert.equal(r.chatRank, 1);
  assert.throws(() => game.finishGame(1, sid, 10), GameError); // single use
});

test('top-5 players per game count for the chat', () => {
  const { game, mk } = setup();
  mk(-1);
  const ins = game.db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)');
  for (let u = 1; u <= 7; u++) ins.run(weekKey(), -1, u, 'catch', 100);
  assert.equal(game.weekRanking()[0].score, 500);
});

test('fair: votes move elo, month results give medals', () => {
  const { game, mk } = setup();
  mk(-1); mk(-2); mk(-3);
  for (const c of [-1, -2, -3]) game.fairRegister(c);
  assert.throws(() => game.fairRegister(-1), /Уже/);
  const voter = 99;
  const { pair } = game.fairPair(-1, voter);
  assert.equal(pair.length, 2);
  assert.ok(!pair.some((p) => p.chat_id === -1), 'own chat is excluded');
  game.fairVote(-1, voter, pair[0].chat_id);
  const elo = game.db.prepare('SELECT elo FROM fair_entries WHERE chat_id = ?').get(pair[0].chat_id).elo;
  assert.ok(elo > 1000);

  game.db.prepare('UPDATE fair_entries SET month = ?').run(prevMonthKey());
  game.finalizeMonthIfNeeded();
  const res = game.db.prepare('SELECT * FROM fair_results ORDER BY rank').all();
  assert.equal(res.length, 3);
  assert.ok(game.getPet(res[0].chat_id).medals.some((m) => m.type === 'gold'));
});

test('«мяу»: cat asks in chat, one person answers via button', () => {
  const { game, sent, edits, mk } = setup();
  const pet = mk(-1);
  pet.hunger = 30; game.savePet(pet);
  const w = game.spawnWant(game.getPet(-1), 'food');
  const msg = sent.at(-1);
  assert.match(msg.text, /Мурка|Пельмень/);
  assert.equal(msg.opts.buttons[0].data, `w:${w.id}`);
  assert.equal(game.state(-1, 1).pet.want.kind, 'food');
  const r = game.respondWant(-1, 2, w.id);
  assert.equal(r.done, true);
  assert.ok(game.getPet(-1).hunger > 50);
  assert.equal(game.openWant(-1), null);
  assert.match(edits.at(-1).text, /Дима/);
  assert.throws(() => game.respondWant(-1, 1, w.id), /не актуально/);
  assert.ok(game.favorites(-1)[0].name === 'Дима');
});

test('cuddle needs three different people', () => {
  const { game, mk } = setup();
  mk(-1);
  game.touchMember(-1, { id: 3, first_name: 'Оля' });
  const w = game.spawnWant(game.getPet(-1), 'cuddle');
  assert.equal(game.respondWant(-1, 1, w.id).done, false);
  assert.throws(() => game.respondWant(-1, 1, w.id), /уже откликнул/);
  assert.equal(game.respondWant(-1, 2, w.id).left, 1);
  assert.equal(game.respondWant(-1, 3, w.id).done, true);
});

test('ignored «мяу» expires: mood drops, cat is offended', () => {
  const { game, edits, mk } = setup();
  mk(-1);
  const before = game.getPet(-1).mood;
  const w = game.spawnWant(game.getPet(-1), 'play');
  game.expireWants(Date.now() + 2 * HOUR);
  const pet = game.loadPet(-1);
  assert.ok(pet.mood < before);
  assert.ok(pet.offended_until > Date.now());
  assert.match(edits.at(-1).text, /Никто не откликнулся/);
  assert.equal(game.db.prepare('SELECT status FROM wants WHERE id = ?').get(w.id).status, 'failed');
});

test('doing the wanted thing in the app answers the «мяу»', () => {
  const { game, mk } = setup();
  const pet = mk(-1);
  pet.clean = 20; game.savePet(pet);
  game.spawnWant(game.getPet(-1), 'litter');
  const r = game.act(-1, 1, 'litter');
  assert.equal(r.want.done, true);
  assert.equal(game.openWant(-1), null);
});

test('life tick: a daytime cat eventually meows', () => {
  const { game, mk } = setup();
  mk(-1);
  game.rnd = () => 0.5;
  const pet = game.getPet(-1);
  pet.next_want_at = 1; game.savePet(pet);
  // pick a moment when, by her routine, she's awake at home
  const awake = game.routine(pet).blocks.filter((b) => ['chill', 'window', 'groom', 'eat', 'play', 'cuddle'].includes(b.kind) && b.to - b.from > 3 * 60e3);
  const t0 = awake[0].from + 60e3, t1 = awake[awake.length - 1].from + 60e3;
  game.lifeTick(game.getChat(-1), game.getPet(-1, t0), t0, 9);
  assert.equal(game.openWant(-1), null, 'at 9:00 the first «мяу» is put off a little, not posted in every chat at once');
  game.lifeTick(game.getChat(-1), game.getPet(-1, t1), t1, 12);
  assert.ok(game.openWant(-1));
  assert.ok(game.loadPet(-1).next_want_at > t1);
});

test('shop: free basics, coins for uncommon, stars for rare; toys wear out', () => {
  const { game, mk } = setup();
  const pet = mk(-1);
  pet.hunger = 20; pet.coins = 100; game.savePet(pet);
  game.act(-1, 1, 'feed', { food: 'kibble' });
  assert.throws(() => game.act(-1, 1, 'feed', { food: 'salmon' }), /нет в запасах/);
  game.buy(-1, 1, 'pouch');
  assert.equal(game.getPet(-1).inv.pouch, ITEMS.pouch.pack);
  game.act(-1, 1, 'feed', { food: 'pouch' });
  assert.equal(game.getPet(-1).inv.pouch, ITEMS.pouch.pack - 1);
  assert.throws(() => game.buy(-1, 1, 'salmon'), /звёзды/);
  game.buy(-1, 1, 'scratcher');
  assert.throws(() => game.buy(-1, 1, 'scratcher'), /Уже есть/);

  assert.throws(() => game.createPurchase(-1, 2, 'tray_smart'), /подрастёт/);
  game.db.prepare('UPDATE pets SET hatched_at = ? WHERE chat_id = -1').run(Date.now() - 30 * DAY);
  const p = game.createPurchase(-1, 2, 'tray_smart');
  assert.equal(p.amount, ITEMS.tray_smart.price.stars);
  assert.equal(game.checkPurchase(p.id, 2, p.amount), null);
  assert.ok(game.checkPurchase(p.id, 3, p.amount));
  game.completePurchase(p.id, 'ch1', 2, p.amount);
  game.completePurchase(p.id, 'ch1', 2, p.amount); // idempotent
  assert.equal(game.getPet(-1).items.filter((i) => i === 'tray_smart').length, 1);
  assert.equal(game.dirtMult(game.getPet(-1)), 0.5);
  assert.ok(game.checkPurchase(p.id, 2, p.amount), 'paid invoice cannot be paid again');

  const t = game.loadPet(-1); t.toys.mouse = 1; t.energy = 100; game.savePet(t);
  const r = game.act(-1, 2, 'play', { toy: 'mouse' });
  assert.match(r.msg, /клочья/);
  assert.equal(game.getPet(-1).toys.mouse, undefined);
});

test('chat reactions: «кис-кис» calls the cat, rate-limited', () => {
  const { game, sent, mk } = setup();
  mk(-1);
  const n = sent.length;
  game.onChatMessage(-1, { text: 'Кис-кис!', from: { id: 1 }, message_id: 5 });
  assert.equal(sent.length, n + 1);
  assert.equal(sent.at(-1).opts.replyTo, 5);
  game.onChatMessage(-1, { text: 'кис кис', from: { id: 2 }, message_id: 6 });
  assert.equal(sent.length, n + 1);
});

test('carry the cat to another group: rules, history, secret carrier revealed for stars', () => {
  const { game, sent, mk } = setup();
  mk(-1, 'Офис');
  game.upsertChat(-2, 'Дача');
  game.touchMember(-2, { id: 1, first_name: 'Маша' });
  game.touchMember(-2, { id: 3, first_name: 'Оля' });
  assert.throws(() => game.movePet(-1, -2, 2), /малознакомым/); // Дима is not friends with the cat yet
  game.addAffinity(-1, 1, 20);
  assert.equal(game.moveTargets(-1, 1)[0].chat_id, -2);
  game.movePet(-1, -2, 1);
  assert.equal(game.loadPet(-1), null);
  const pet = game.getPet(-2);
  assert.ok(pet);
  assert.ok(sent.some((m) => m.chat === -1 && /унесли/.test(m.text) && !/Маша/.test(m.text)), 'old chat is told, carrier stays secret');
  assert.throws(() => game.movePet(-2, -1, 1), /привыкает/); // cooldown

  const h = game.petHistory(pet, 3);
  assert.deepEqual(h.stays.map((s) => s.title), ['Офис', 'Дача']);
  assert.equal(h.moves[0].who, null);
  assert.equal(game.petHistory(pet, 1).moves[0].who, 'Маша'); // the carrier sees herself
  assert.equal(game.departedCats(-1, 2)[0].who, null);

  const p = game.createPurchase(-2, 3, `reveal:${h.moves[0].id}`);
  assert.equal(game.checkPurchase(p.id, 3, p.amount), null);
  game.completePurchase(p.id, 'ch', 3, p.amount);
  assert.equal(game.petHistory(game.getPet(-2), 3).moves[0].who, 'Маша');
  assert.throws(() => game.createPurchase(-2, 3, `reveal:${h.moves[0].id}`), /уже знаешь/);

  // one cat per group
  game.upsertChat(-3, 'Третий'); game.createPet(-3, 1, { random: true });
  game.db.prepare('UPDATE pets SET last_moved_at = 0').run();
  game.addAffinity(-2, 1, 20);
  assert.throws(() => game.movePet(-2, -3, 1), /одна кошка/);
});

test('before adoption anyone can rename or swap the kitten; after — locked', () => {
  const { game } = setup();
  game.upsertChat(-1, 'A');
  game.createPet(-1, 1, { random: true });
  game.restyle(-1, 2, { name: 'Зефирка' });
  game.restyle(-1, 2, { look: { fur: '#2e2a2b', pattern: 'tuxedo' } });
  const p = game.loadPet(-1);
  assert.equal(p.name, 'Зефирка');
  assert.equal(p.look.pattern, 'tuxedo');
  assert.throws(() => game.restyle(-1, 2, { name: '  ' }), /пустым/);
  game.warmEgg(-1, 1); game.warmEgg(-1, 2);
  assert.throws(() => game.restyle(-1, 1, { random: true }), /уже приютили/);
});

test('about 30% are tomcats, and every text speaks about them in the right gender', () => {
  const { game, sent } = setup();
  let males = 0;
  for (let i = 0; i < 600; i++) { game.upsertChat(-1000 - i, 'x'); if (game.createPet(-1000 - i, 1, { random: true }).gender === 'm') males++; }
  assert.ok(males > 130 && males < 230, `males: ${males}`);

  game.upsertChat(-5, 'Кото-чат');
  game.touchMember(-5, { id: 1, first_name: 'Маша' }); game.touchMember(-5, { id: 2, first_name: 'Дима' });
  game.createPet(-5, 1, { random: true, gender: 'm', name: 'Барсик' });
  game.warmEgg(-5, 1); game.warmEgg(-5, 2);
  const hello = sent.at(-1).text;
  assert.match(hello, /Теперь он — кот этого чата/);
  assert.doesNotMatch(hello, /[{}|]/);
  const w = game.spawnWant(game.getPet(-5), 'stuck');
  assert.doesNotMatch(sent.at(-1).text, /[{}]/);
  assert.doesNotMatch(game.openWant(-5).text, /Залезла|Застряла|Забралась/);
  game.respondWant(-5, 2, w.id);
  assert.equal(game.state(-5, 1).pet.gender, 'm');
});

test('switching the kitten to a tomcat swaps a stock female name', () => {
  const { game } = setup();
  game.upsertChat(-1, 'A');
  game.createPet(-1, 1, { random: true, gender: 'f', name: 'Мурка' });
  game.restyle(-1, 1, { gender: 'm' });
  assert.notEqual(game.loadPet(-1).name, 'Мурка');
  game.restyle(-1, 1, { name: 'Зефир' });
  game.restyle(-1, 1, { gender: 'f' });
  assert.equal(game.loadPet(-1).name, 'Зефир'); // custom names stay
});

test('age: kittens grow every 5 days, stages follow age, habits and games unlock', () => {
  const { game, sent, mk } = setup();
  mk(-1);
  assert.throws(() => game.startGame(-1, 1, 'power'), /мал/);
  assert.equal(game.hasHabit(game.loadPet(-1), 'mischief'), false);
  const t0 = Date.now();
  const p = game.loadPet(-1);
  p.hatched_at = t0 - 8 * DAY; game.savePet(p);
  game.db.prepare('UPDATE pets SET hatched_at = ? WHERE id = ?').run(p.hatched_at, p.id);
  const pet = game.getPet(-1);
  game.lifeTick(game.getChat(-1), pet, t0, 12);
  const grown = game.loadPet(-1);
  assert.equal(grown.stage, 2);
  assert.equal(grown.counters.grown, 1);
  assert.ok(grown.counters.size > 10);
  assert.ok(sent.some((m) => /День роста/.test(m.text) && /Подросток|подросток/.test(m.text)));
  assert.equal(sent.filter((m) => /Прыжок на шкаф/.test(m.text)).length, 1, 'day-5 game announced once');
  assert.ok(sent.some((m) => /В магазине появилось/.test(m.text)), 'new shop items announced');
  assert.ok(game.hasHabit(grown, 'door'));
  assert.equal(game.state(-1, 1).pet.age.days, 8);
  game.lifeTick(game.getChat(-1), game.getPet(-1), t0 + 60e3, 12);
  assert.equal(sent.filter((m) => /День роста/.test(m.text)).length, 1, 'no double growth');
});

test('kitten for two: invite, both get every «мяу» privately, both copies are updated', () => {
  const { game, sent, edits } = setup();
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  assert.ok(game.isPair(chat));
  assert.equal(game.invitePreview(invite, 12).from, 'Маша');
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  assert.throws(() => game.joinPair(invite, { id: 13, first_name: 'Лишний' }), /уже двое/);
  assert.equal(game.getChat(chat).title, 'Маша 💞 Дима');
  assert.deepEqual(sent.at(-1).chat === 11 || sent.at(-1).chat === 12, true, 'pair news goes to people, not to a group');

  game.createPet(chat, 11, { random: true });
  game.warmEgg(chat, 11); game.warmEgg(chat, 12);
  const n = sent.length;
  const w = game.spawnWant(game.getPet(chat), 'play');
  const copies = sent.slice(n);
  assert.deepEqual(copies.map((m) => m.chat).sort(), [11, 12]);
  assert.equal(copies[0].opts.linkChat, chat);
  game.respondWant(chat, 12, w.id);
  const ed = edits.slice(-2).map((e) => e.chat).sort();
  assert.deepEqual(ed, [11, 12]);
  assert.match(edits.at(-1).text, /Дима/);
});

test('breeds: most kittens have no breed, pedigrees are rare, hand-made ones have no breed', async () => {
  const { rollBreed, breedInfo, BREEDS } = await import('../public/shared.js');
  const count = {};
  for (let i = 0; i < 5000; i++) { const t = breedInfo(rollBreed().breed).tier; count[t] = (count[t] || 0) + 1; }
  assert.ok(count.none > 3200 && count.none < 3800, JSON.stringify(count));
  assert.ok((count.legendary || 0) < 120, 'legendary ≈ 1%');
  const mc = rollBreed(() => 0.999);
  assert.equal(breedInfo(mc.breed).tier, 'legendary');
  assert.ok(BREEDS[mc.breed].look.ears.includes(mc.look.ears));

  const { game } = setup();
  game.upsertChat(-1, 'A');
  game.rnd = (() => { let n = 0; return () => (n++ < 20 ? 0.999 : Math.random()); })(); // the luckiest box
  game.createPet(-1, 1, { random: true });
  assert.equal(breedInfo(game.loadPet(-1).breed).tier, 'legendary');
  game.restyle(-1, 1, { look: { fur: '#9a9a9a' } });
  assert.equal(game.loadPet(-1).breed, '', 'a hand-made look has no breed');
});

test('the cat posts at most 4 times a day: 3 «мяу» (2 of them food) + 1 extra; replies and big events are free', (t) => {
  const { game, sent, mk } = setup();
  const realNow = Date.now();
  const d = new Date(realNow + DAY + config.tzOffset * HOUR);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 9) - config.tzOffset * HOUR; // tomorrow 09:00 local
  let now = start;
  t.mock.method(Date, 'now', () => now);
  mk(-1);
  game.rnd = () => 0.5;
  sent.length = 0;
  // a whole day of minute ticks, every «мяу» answered at once so the next one may come
  for (; now < start + 14 * HOUR; now += 60e3) {
    const pet = game.getPet(-1, now);
    Object.assign(pet, { hunger: 50, mood: 50, clean: 80, energy: 80, health: 90, sleep_until: 0 }); game.savePet(pet);
    game.lifeTick(game.getChat(-1), game.getPet(-1, now), now, 9 + Math.floor((now - start) / HOUR));
    const w = game.openWant(-1);
    if (w) game.db.prepare(`UPDATE wants SET status = 'done' WHERE id = ?`).run(w.id);
  }
  const wants = game.db.prepare('SELECT kind FROM wants WHERE chat_id = -1 ORDER BY id').all().map((r) => r.kind);
  assert.equal(wants.length, 3);
  assert.equal(wants.filter((k) => k === 'food').length, 2);
  assert.ok(sent.length <= 4, `posted ${sent.length} times`);
  // the next day: one extra post, then silence; replies to people and big events still go
  now = start + DAY;
  assert.equal(game.notify(-1, 'шалость 1'), true);
  assert.equal(game.notify(-1, 'шалость 2'), false);
  assert.equal(game.notify(-1, 'Мяу?', { replyTo: 5 }), true);
  assert.equal(game.notify(-1, 'заболела', { kind: 'always' }), true);
  assert.equal(game.postsLeft(-1).want, 3);
});

test('routine: the day is planned from 00:00 to 24:00, she walks outside and comes back with a story', async () => {
  const { planDay, localDayStart } = await import('../src/routine.js');
  const day = localDayStart(Date.now());
  for (const stage of [1, 3]) {
    const plan = planDay({ id: 7, traits: ['sleepy'], stage, zoomies: stage > 1 }, day);
    assert.equal(plan[0].from, day);
    assert.equal(plan.at(-1).to, day + 24 * HOUR);
    for (let i = 1; i < plan.length; i++) assert.equal(plan[i].from, plan[i - 1].to, 'no gaps');
    assert.equal(plan.filter((b) => b.kind === 'walk').length, stage > 1 ? 2 : 1, 'kittens walk once, grown cats twice');
    assert.deepEqual(planDay({ id: 7, traits: ['sleepy'], stage, zoomies: stage > 1 }, day), plan, 'same plan all day');
  }

  const { game, mk } = setup();
  mk(-1);
  const pet = game.getPet(-1);
  const walk = game.routine(pet).blocks.find((b) => b.kind === 'walk');
  const t = walk.from + 60e3;
  assert.equal(game.routineTick(game.getChat(-1), game.getPet(-1, t), t), true);
  const out = game.loadPet(-1);
  assert.equal(out.outside_until, walk.to);
  assert.equal(game.routine(out, t).current.kind, 'walk');
  assert.ok(game.currentWalk(out).spot.name);
  // at home things wait; the tray can be cleaned
  game.db.prepare('UPDATE pets SET outside_until = ? WHERE id = ?').run(Date.now() + HOUR, out.id);
  assert.throws(() => game.act(-1, 1, 'feed'), /гуляет на улице/);
  const p2 = game.getPet(-1); p2.clean = 40; game.savePet(p2);
  assert.ok(game.act(-1, 1, 'litter'));
  assert.equal(game.catsOutside().length, 1);
  assert.equal(game.catsOutside()[0].id, `cat-${out.id}`);
  // back home
  const back = Date.now() + HOUR + 60e3;
  game.routineTick(game.getChat(-1), game.getPet(-1, back), back);
  assert.equal(game.loadPet(-1).outside_until, 0);
  const [w] = game.recentWalks(game.loadPet(-1));
  assert.match(w.story, /—/);
  assert.equal(game.catsOutside().length, 0);
});
