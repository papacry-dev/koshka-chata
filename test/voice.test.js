import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, HOUR, DAY, POSTS_PER_DAY } from '../src/config.js';
import { WANTS, TRAITS, g } from '../public/shared.js';
import * as v from '../src/voice.js';

const GENDERS = ['m', 'f'];
const traits = Object.keys(TRAITS);
const kinds = Object.keys(WANTS);
const flat = (x) => (typeof x === 'string' ? [x] : Object.values(x).flatMap(flat));
const newLines = () => flat([v.MORE, v.BY_TRAIT, v.BY_KITTEN, v.BY_WISE, v.ALARM.slice(3), v.ZOOMIES.slice(2), v.MORE_DONE, v.MORE_FAIL, v.MOMENTS, v.KIS, v.MEOW_BACK.slice(5), v.REPLY, v.SICK_HEAD, v.GROWTH_HEAD, v.WEEKLY_HEAD]);

function setup({ gender = 'f', warmers = 2 } = {}) {
  const sent = [];
  const edits = [];
  let mid = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts = {}) => { sent.push({ chat, text, opts }); opts.onSent?.(++mid, chat); },
    edit: (chat, messageId, text) => edits.push({ chat, messageId, text }),
    react: () => {},
  });
  const names = ['Маша', 'Дима', 'Оля'];
  const mk = (chatId = -1) => {
    game.upsertChat(chatId, 'Чат');
    names.forEach((first_name, i) => game.touchMember(chatId, { id: i + 1, first_name }));
    game.createPet(chatId, 1, { random: true, gender, name: 'Пельмень' });
    for (let i = 1; i <= Math.max(warmers, config.hatchWarmers); i++) { try { game.warmEgg(chatId, i); } catch { /* already home */ } }
    return game.getPet(chatId);
  };
  const tune = (patch) => { const p = game.loadPet(-1); Object.assign(p, patch); game.savePet(p); return p; };
  return { game, sent, edits, mk, tune };
}

test('every text resolves for a tomcat and a cat, is short and has no long dash or money talk', () => {
  for (const line of newLines()) {
    for (const gender of GENDERS) {
      const t = g(gender, line).replace(/\{(name|uname|cm)\}/g, 'x');
      assert.doesNotMatch(t, /[{}|]/, line);
      assert.ok(t.length <= 120, `${t.length}: ${line}`);
      assert.doesNotMatch(t, /—|монет|звёзд(?!оч)|⭐|🪙|купи|магазин|донат/i, line);
    }
  }
});

test('no feminine-only forms about the cat outside {m|f}', () => {
  const same = newLines().filter((s) => g('m', s) === g('f', s));
  const fem = /(?<![а-яё])(?!(?:стола|пола|одеяла|дела|пила|сначала|тепла)(?![а-яё]))[а-яё]{2,}(?:ла|лась)(?![а-яё])/i;
  const suspicious = same.filter((s) => fem.test(s) && /(?<![а-яё])я(?![а-яё])/i.test(s));
  assert.deepEqual(suspicious, []);
  // a masculine stem glued to a suffix («принёсла», «вёла») never happens
  for (const line of newLines()) assert.doesNotMatch(g('f', line), /(шёл|нёс|вёл|лёг)(а|ла)(?![а-яё])/i, line);
});

test('pool sizes: 6+ new lines per want, 3 per trait for food, play, cuddle', () => {
  for (const k of kinds) assert.ok(new Set(v.MORE[k]).size >= 6, k);
  assert.ok(v.MORE.food.length + WANTS.food.texts.length >= 28, 'two food «мяу» a day for 14 days');
  for (const t of traits) for (const k of ['food', 'play', 'cuddle']) assert.equal(new Set(v.BY_TRAIT[t][k]).size, 3, `${t} ${k}`);
  for (const m of Object.values(v.MOMENTS)) assert.equal(new Set(Object.values(m)).size, traits.length);
});

test('every trait has its own voice at every age, and nobody else gets it', () => {
  for (const stage of [1, 2, 3, 4]) {
    for (const gender of GENDERS) {
      for (const t of traits) {
        for (const k of ['food', 'play', 'cuddle']) {
          const heard = v.wantGroups(k, { stage, gender, traits: [t] }).flat();
          assert.ok(v.BY_TRAIT[t][k].some((s) => heard.includes(s)), `${t} ${k} stage ${stage}`);
          const other = traits.find((x) => x !== t);
          const without = v.wantGroups(k, { stage, gender, traits: [other] }).flat();
          assert.ok(!v.BY_TRAIT[t][k].some((s) => without.includes(s)));
        }
      }
    }
  }
});

test('a kitten speaks shorter, a wise cat calmer', () => {
  for (const k of kinds) {
    const kitten = v.wantGroups(k, { stage: 1, gender: 'f', traits: ['chatty', 'neat'] }).flat();
    assert.ok(kitten.length >= (k === 'food' ? 12 : 5), k);
    for (const s of kitten) assert.ok(g('f', s).length <= v.KITTEN_MAX, s);
    for (const s of v.wantGroups(k, { stage: 4, gender: 'f', traits: ['playful', 'glutton'] }).flat()) assert.doesNotMatch(s, /!|[А-ЯЁ]{3}/, s);
  }
});

test('no repeat while unused lines exist; then the longest-forgotten comes back', () => {
  const groups = [['а', 'б'], ['в']];
  const used = new Map();
  for (let i = 1; i <= 3; i++) used.set(v.chooseLine(groups, 'f', used, () => 0.99), i);
  assert.equal(used.size, 3);
  const oldest = [...used].sort((a, b) => a[1] - b[1])[0][0];
  assert.equal(v.chooseLine(groups, 'f', used, Math.random), oldest);
});

test('in the game a «мяу» line is not said twice in 14 days', () => {
  for (const gender of GENDERS) {
    const { game, mk, tune } = setup({ gender });
    mk();
    tune({ stage: 3 });
    const t0 = Date.now();
    const said = [];
    for (let day = 0; day < 14; day++) {
      for (let n = 0; n < 2; n++) {
        const w = game.spawnWant(game.getPet(-1), 'food', t0 + day * DAY + n * HOUR);
        game.db.prepare(`UPDATE wants SET status = 'done' WHERE id = ?`).run(w.id);
        game.db.prepare('UPDATE chats SET post_n = 0, post_extra = 0').run();
        said.push(w.text);
      }
    }
    assert.equal(new Set(said).size, said.length);
  }
});

test('outcomes: nobody is blamed for coming, and a regular is thanked', () => {
  const { game, sent, edits, mk } = setup();
  mk();
  let w = game.spawnWant(game.getPet(-1), 'cuddle');
  game.respondWant(-1, 1, w.id);
  const n = sent.length;
  game.expireWants(Date.now() + 2 * HOUR);
  assert.match(edits.at(-1).text, /Откликнулись: Маша/);
  assert.doesNotMatch(edits.at(-1).text, /Никто/);
  assert.equal(sent.length, n, 'outcomes edit the message, they do not add one');

  const answer = () => {
    game.db.prepare('UPDATE chats SET post_n = 0, post_extra = 0').run();
    w = game.spawnWant(game.getPet(-1), 'food'); // a button answers it; the play «мяу» is a game's
    game.respondWant(-1, 2, w.id);
    return edits.at(-1).text;
  };
  assert.doesNotMatch(answer(), /раз, когда/);
  answer();
  assert.match(answer(), /3-й раз, когда Дима/);
});

test('other messages: the news is on the first line and the cat adds its own words', () => {
  for (const gender of GENDERS) {
    const { game, sent, mk, tune } = setup({ gender });
    const pet = mk();
    const spoken = (moment, text) => pet.traits.some((t) => text.includes(g(gender, v.MOMENTS[moment][t])));
    const first = (text) => text.split('\n')[0];
    let m = sent.at(-1).text;
    assert.match(first(m), /Пельмень теперь дома/);
    assert.ok(spoken('hatched', m), m);

    game.mischief(game.getChat(-1), game.getPet(-1), Date.now());
    m = sent.at(-1).text;
    assert.match(first(m), /Пельмень/);
    assert.ok(spoken('mischief', m), m);

    game.db.prepare(`UPDATE chats SET post_n = 0, post_extra = 0`).run();
    game.gift(game.getChat(-1), game.getPet(-1), Date.now());
    m = sent.at(-1).text;
    assert.match(first(m), /подарок/);
    assert.ok(spoken('gift', m), m);

    game.db.prepare('UPDATE pets SET hatched_at = ? WHERE chat_id = -1').run(Date.now() - 6 * DAY);
    game.grow(game.getPet(-1));
    m = sent.at(-1).text;
    assert.match(first(m), /День роста.*Пельмень.*см/);
    assert.ok(spoken('growth', m), m);

    tune({ health: 20, updated_at: Date.now() - 60e3 });
    game.getPet(-1);
    m = sent.at(-1).text;
    assert.match(first(m), /заболел/);
    assert.ok(spoken('sick', m), m);

    m = game.dailyReport(game.getChat(-1), game.loadPet(-1), Date.now());
    assert.match(first(m), /Пельмень/);
    assert.ok(spoken('weekly', m), m);

    game.onChatMessage(-1, { text: 'кис-кис', from: { id: 1 }, message_id: 5 });
    assert.match(sent.at(-1).text, /Пельмень/);
    for (const s of sent) assert.doesNotMatch(s.text, /[{}]|undefined|NaN/);
  }
});

test('a reply to the cat gets an answer, rarely; replies to people do not', () => {
  const { game, sent, mk, tune } = setup();
  mk();
  tune({ sleep_until: 0 });
  const toCat = { text: 'какая ты хорошая', from: { id: 1 }, message_id: 9, reply_to_message: { message_id: 3, from: { is_bot: true }, caption: '🐈 Пельмень: мяу' } };
  const n = sent.length;
  game.onChatMessage(-1, { ...toCat, reply_to_message: { message_id: 3, from: { is_bot: false }, text: 'Пельмень молодец' } });
  game.onChatMessage(-1, { ...toCat, reply_to_message: { message_id: 3, from: { is_bot: true }, text: 'другой бот' } });
  assert.equal(sent.length, n);
  game.onChatMessage(-1, toCat);
  assert.equal(sent.length, n + 1);
  assert.equal(sent.at(-1).opts.replyTo, 9);
  game.onChatMessage(-1, { ...toCat, message_id: 10 });
  assert.equal(sent.length, n + 1, 'cooldown');

  const w = game.spawnWant(game.getPet(-1), 'play');
  tune({ counters: {} });
  const mid = JSON.parse(game.db.prepare('SELECT messages FROM wants WHERE id = ?').get(w.id).messages)[0].m;
  game.onChatMessage(-1, { ...toCat, message_id: 11, reply_to_message: { message_id: mid, from: { is_bot: true }, text: 'x' } });
  assert.equal(sent.at(-1).opts.replyTo, 11);
});

test('tick alerts use the right gender', () => {
  for (const gender of GENDERS) {
    const { game, sent, mk, tune } = setup({ gender });
    mk();
    game.rnd = () => 0.99; // no random nap, prank or gift this tick: they would take the alert's place (failed ~1 run in 9)
    const noon = Date.UTC(2027, 0, 5, 12) - config.tzOffset * HOUR;
    tune({ hunger: 10, sleep_until: 0, updated_at: noon, next_want_at: noon + DAY });
    game.db.prepare('UPDATE pets SET hatched_at = ?').run(noon);
    game.db.prepare(`UPDATE chats SET last_report_day = '2027-01-05'`).run();
    game.tick(noon);
    assert.ok(sent.some((m) => m.text.includes(gender === 'm' ? 'очень голодный' : 'очень голодная')), sent.at(-1).text);
  }
});

test('even the biggest message fits a photo caption; the daily limit is unchanged', () => {
  const long = `Заголовок\n${'строка из десяти\n'.repeat(100)}`;
  assert.ok(v.fit(long).length <= v.MESSAGE_MAX);
  assert.equal(POSTS_PER_DAY, 4);
  const { game, sent, mk } = setup();
  mk();
  game.db.prepare('UPDATE pets SET hatched_at = ?').run(Date.now() - 60 * DAY);
  game.notify(-1, long);
  game.announceUnlocks(game.getPet(-1));
  for (const m of sent) assert.ok(m.text.length <= v.MESSAGE_MAX);
});

test('a cat without traits never says an empty line', () => {
  for (const m of Object.keys(v.MOMENTS)) assert.ok(v.own(m, { traits: [] }));
});
