// «Твои котики» and the box (the designer's round 6, idea 11): a home's row says where you are awaited, and the kitten
// shows its places for caresses like a «мяу». The server gives the facts (game.userChats), public/shared.js words them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { g, homeRow, warmRule, nameAcc, WANTS } from '../public/shared.js';

/** As on the live server: a kitten stays when two different people caressed it. */
function newGame(t) {
  const was = config.hatchWarmers;
  config.hatchWarmers = 2;
  t.after(() => { config.hatchWarmers = was; });
  const game = new Game(openDb(':memory:'));
  const row = (userId, chatId) => game.userChats(userId).find((c) => c.chat_id === chatId);
  const group = (chatId, title, ids = [1, 2, 3]) => {
    game.upsertChat(chatId, title);
    for (const id of ids) game.touchMember(chatId, { id, first_name: ['', 'Аня', 'Боря', 'Вика', 'Гоша'][id] });
  };
  return { game, row, group };
}

test('userChats: the kitten in the box waits for caresses 0 → 1 → 2, then lives at home (a кот and a кошка)', (t) => {
  const { game, row, group } = newGame(t);
  for (const [chat, gender] of [[-1, 'm'], [-2, 'f']]) {
    group(chat, 'Книжный клуб');
    game.createPet(chat, 1, { name: 'Пушок', gender, random: true });
    assert.equal(row(1, chat).gender, gender);
    assert.equal(row(1, chat).status, 'egg');
    assert.deepEqual(row(1, chat).egg, { need: 2, have: 0, mine: false });
    game.warmEgg(chat, 1);
    assert.deepEqual(row(1, chat).egg, { need: 2, have: 1, mine: true }, 'Аня caressed: 1 of 2, waits for others');
    assert.deepEqual(row(2, chat).egg, { need: 2, have: 1, mine: false }, 'Боря has not yet');
    game.warmEgg(chat, 2);
    assert.equal(row(1, chat).egg, null);
    assert.equal(row(1, chat).status, 'alive');
    assert.equal(row(1, chat).stage, 1);
    assert.equal(row(1, chat).people, null, 'a group has no «half»');
    assert.equal(row(1, chat).moved, null);
  }
});

test('userChats: an open «мяу» waits for me until I answer it; a «мяу» for three still waits for others', (t) => {
  const { game, row, group } = newGame(t);
  for (const [chat, gender] of [[-1, 'm'], [-2, 'f']]) {
    group(chat, 'Офис на Лесной');
    game.createPet(chat, 1, { name: 'Маркиза', gender, random: true });
    game.warmEgg(chat, 1); game.warmEgg(chat, 2);
    assert.equal(row(1, chat).want, null, 'no «мяу» — nothing waits');
    const w = game.spawnWant(game.getPet(chat), 'cuddle');
    assert.deepEqual(row(1, chat).want, { kind: 'cuddle', need: 3, have: 0, mine: false });
    game.respondWant(chat, 1, w.id);
    assert.deepEqual(row(1, chat).want, { kind: 'cuddle', need: 3, have: 1, mine: true });
    assert.deepEqual(row(2, chat).want, { kind: 'cuddle', need: 3, have: 1, mine: false });
    game.respondWant(chat, 2, w.id);
    game.respondWant(chat, 3, w.id);
    assert.equal(row(2, chat).want, null, 'three answered: the «мяу» is closed');
    const food = game.spawnWant(game.getPet(chat), 'food');
    assert.equal(row(3, chat).want.kind, 'food');
    game.respondWant(chat, 3, food.id);
    assert.equal(row(1, chat).want, null, 'one answer feeds the cat');
    // a «мяу» whose time is out is not shown even before the minute tick closes it
    const late = game.spawnWant(game.getPet(chat), 'play');
    assert.equal(row(1, chat).want.kind, 'play');
    game.db.prepare('UPDATE wants SET expires_at = ? WHERE id = ?').run(Date.now() - 1000, late.id);
    assert.equal(row(1, chat).want, null);
  }
});

test('userChats: a pair says how many people are in it; the half comes and caresses too', (t) => {
  const { game, row } = newGame(t);
  for (const gender of ['m', 'f']) {
    const { chat, invite } = game.createPair({ id: 1, first_name: 'Аня' });
    assert.equal(row(1, chat).kind, 'pair');
    assert.equal(row(1, chat).people, 1, 'the half has not come');
    assert.equal(row(1, chat).status, null);
    game.createPet(chat, 1, { name: 'Нюша', gender, random: true });
    game.warmEgg(chat, 1);
    assert.deepEqual(row(1, chat).egg, { need: 2, have: 1, mine: true });
    game.joinPair(invite, { id: 5, first_name: 'Дима' });
    assert.equal(row(1, chat).people, 2);
    assert.equal(row(1, chat).title, 'Аня 💞 Дима');
    assert.deepEqual(row(5, chat).egg, { need: 2, have: 1, mine: false });
    game.warmEgg(chat, 5);
    assert.equal(row(5, chat).status, 'alive');
    assert.equal(row(5, chat).gender, gender);
  }
});

test('userChats: the cat carried away last; a new kitten or a cat that left for the neighbour later hides it', (t) => {
  const { game, row, group } = newGame(t);
  for (const [from, to, gender] of [[-1, -2, 'm'], [-3, -4, 'f']]) {
    group(from, 'Дача', [1, 4]);
    group(to, 'Работа Гоши', [4]);
    game.createPet(from, 1, { name: 'Барсик', gender, random: true });
    game.warmEgg(from, 1); game.warmEgg(from, 4);
    game.addAffinity(from, 4, 50);
    game.movePet(from, to, 4);
    const left = row(1, from);
    assert.equal(left.status, null, 'the home is empty: the box is closed');
    assert.equal(left.moved.name, 'Барсик');
    assert.equal(left.moved.gender, gender);
    assert.ok(left.moved.at > 0);
    assert.equal(row(4, to).moved, null, 'the cat lives there now');
    game.createPet(from, 1, { name: 'Мурка', gender: 'f', random: true });
    assert.equal(row(1, from).moved, null, 'a new kitten in the box');
    game.db.prepare(`UPDATE pets SET status = 'gone', gone_at = ? WHERE chat_id = ? AND status != 'gone'`).run(Date.now() + 1000, from);
    assert.equal(row(1, from).status, null);
    assert.equal(row(1, from).moved, null, 'the last one went to the neighbour: nobody carried it away');
  }
});

const home = (c) => homeRow({ chat_id: -1, kind: 'group', title: 'Офис', house: null, pet_name: null, status: null, stage: null, gender: null,
  want: null, egg: null, people: null, moved: null, ...c });

test('row: the cat\'s name and age; «🍽 Мяу!» with the want\'s emoji only until you answer', () => {
  const cat = { pet_name: 'Маркиза', status: 'alive', stage: 3, gender: 'f' };
  assert.deepEqual(home(cat), { title: 'Офис', sub: 'Маркиза · взрослая', pill: null });
  assert.equal(home({ ...cat, pet_name: 'Тимофей', gender: 'm' }).sub, 'Тимофей · взрослый');
  assert.deepEqual([1, 2, 4].map((stage) => home({ ...cat, stage, gender: 'm' }).sub), ['Маркиза · котёнок', 'Маркиза · подросток', 'Маркиза · мудрый кот']);
  assert.equal(home({ ...cat, stage: 4 }).sub, 'Маркиза · мудрая кошка');
  assert.equal(home({ ...cat, gender: 'm', stage: 1, house: 'Тёплая лежанка' }).sub, 'Маркиза · котёнок · 🏠 «Тёплая лежанка»');
  for (const [kind, def] of Object.entries(WANTS)) {
    assert.deepEqual(home({ ...cat, want: { kind, need: def.need, have: 0, mine: false } }).pill, { cls: 'hot', text: `${def.emoji} Мяу!` });
  }
  assert.equal(home({ ...cat, want: { kind: 'cuddle', need: 3, have: 1, mine: true } }).pill, null, 'answered: nothing waits for you');
});

test('row: the kitten in the box — «🤲 Приласкать» until you did, then «🤲 1 из 2»', () => {
  const kitten = { pet_name: 'Пушок', status: 'egg', stage: 0, gender: 'm' };
  assert.deepEqual(home({ ...kitten, egg: { need: 2, have: 1, mine: false } }), { title: 'Офис', sub: 'Пушок в коробке', pill: { cls: 'hot', text: '🤲 Приласкать' } });
  assert.deepEqual(home({ ...kitten, egg: { need: 2, have: 1, mine: true } }).pill, { cls: 'wait', text: '🤲 1 из 2' });
  assert.deepEqual(home({ ...kitten, egg: { need: 3, have: 2, mine: true } }).pill, { cls: 'wait', text: '🤲 2 из 3' });
});

test('row: a pair has one heart; without its half it calls for one; a closed box opens; who was carried away', () => {
  const pair = { kind: 'pair', title: 'Аня 💞 …', people: 1 };
  assert.deepEqual(home({ ...pair, pet_name: 'Нюша', status: 'egg', stage: 0, gender: 'f', egg: { need: 2, have: 1, mine: true } }),
    { title: 'Аня 💞 …', sub: 'Нюша · ждёт половинку', pill: { cls: 'go', text: '💌 Позвать' } });
  assert.deepEqual(home(pair), { title: 'Аня 💞 …', sub: 'Половинка ещё не пришла', pill: { cls: 'go', text: '💌 Позвать' } });
  const two = home({ kind: 'pair', title: 'Аня 💞 Дима', people: 2, pet_name: 'Пуговка', status: 'alive', stage: 2, gender: 'f' });
  assert.deepEqual(two, { title: 'Аня 💞 Дима', sub: 'Пуговка · подросток', pill: null });
  assert.equal((two.title.match(/💞/g) || []).length, 1);
  assert.deepEqual(home({}), { title: 'Офис', sub: 'Кто-то шуршит в коробке', pill: { cls: 'go', text: '📦 Открыть' } });
  assert.deepEqual(home({ kind: 'pair', people: 2 }).pill, { cls: 'go', text: '📦 Открыть' });
  const moved = (name, gender) => home({ moved: { name, gender, at: 1 } });
  assert.deepEqual(moved('Барсик', 'm'), { title: 'Офис', sub: 'Барсика унесли', pill: { cls: 'go', text: '📦 Открыть' } });
  assert.equal(moved('Мурка', 'f').sub, 'Мурку унесли');
  assert.equal(moved('Шерлок', 'm').sub, 'Кота Шерлок унесли', 'unsure how the word changes: the phrase of the chat message');
  assert.equal(moved('Персик', 'f').sub, 'Кошку Персик унесли');
});

test('row: no form braces are left for a кот or a кошка', () => {
  const rows = [];
  for (const gender of ['m', 'f']) {
    for (const stage of [1, 2, 3, 4]) rows.push(home({ pet_name: 'Ириска', status: 'alive', stage, gender, want: { kind: 'stuck', need: 1, have: 0, mine: false } }));
    rows.push(home({ pet_name: 'Ириска', status: 'egg', stage: 0, gender, egg: { need: 2, have: 0, mine: false } }));
    for (const name of ['Барсик', 'Мурка', 'Сэр Мурлыка', 'Tom']) rows.push(home({ moved: { name, gender, at: 1 } }));
  }
  for (const r of rows) assert.doesNotMatch(`${r.sub} ${r.pill?.text || ''}`, /[{}|]/, r.sub);
});

test('names in the accusative only where the rule is sure', () => {
  const m = (n) => nameAcc(n, 'm'), f = (n) => nameAcc(n, 'f');
  assert.deepEqual(['Барсик', 'Мурзик', 'Черныш', 'Феликс', 'Семён', 'Компот', 'Котлетос', 'Маркиз', 'Боцман', 'Тимофей', 'Пушок', 'Пельмень', 'Шмель'].map(m),
    ['Барсика', 'Мурзика', 'Черныша', 'Феликса', 'Семёна', 'Компота', 'Котлетоса', 'Маркиза', 'Боцмана', 'Тимофея', 'Пушка', 'Пельменя', 'Шмеля']);
  assert.deepEqual(['Васька', 'Тиша', 'Кузя', 'Филя', 'Тимоха'].map(m), ['Ваську', 'Тишу', 'Кузю', 'Филю', 'Тимоху']);
  assert.deepEqual(['Мурка', 'Луна', 'Дуся', 'Маркиза', 'Сёмга'].map(f), ['Мурку', 'Луну', 'Дусю', 'Маркизу', 'Сёмгу']);
  assert.equal(f('Мими'), 'Мими', 'does not change at all');
  // a vowel may drop out (Дымок → Дымка, Лев → Льва, Ветер → Ветра) or the name is not one Russian word: no guess
  for (const n of ['Шерлок', 'Дымок', 'Уголёк', 'Лев', 'Ветер', 'Огурец', 'Воробей', 'Сэр Мурлыка', 'Tom', 'Мур-мур', '']) assert.equal(m(n), null, n);
  assert.equal(f('Персик'), null, 'a she-cat named Персик');
  assert.equal(m('Иа'), null);
});

test('the rule under the places for caresses: how many people, for a group and for a pair', () => {
  assert.equal(warmRule(2), 'Останется в чате, когда приласкают двое');
  assert.equal(warmRule(3), 'Останется в чате, когда приласкают трое');
  assert.equal(warmRule(9), 'Останется в чате, когда приласкают 9 человек');
  assert.equal(warmRule(2, true), 'Останется у вас, когда приласкаете оба');
  assert.equal(g('m', warmRule(1)), 'Останется в чате, когда его приласкают');
  assert.equal(g('f', warmRule(1, true)), 'Останется у вас, когда её приласкаете');
});

test('tap targets of the new rows and the box are 44 px or more', () => {
  const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const rule = (sel) => new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{[^}]*min-height: (\\d+)px`).exec(css)?.[2];
  for (const sel of ['.home-row', '.house-band', '.restyle button', '.hist-row .btn.star']) assert.ok(Number(rule(sel)) >= 44, `${sel}: ${rule(sel)}`);
});
