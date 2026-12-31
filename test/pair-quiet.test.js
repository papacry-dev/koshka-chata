import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import * as voice from '../src/voice.js';
import { config, CHAT_REPLIES_PER_DAY } from '../src/config.js';
import { WANTS, TRAITS, HABITS, habitName } from '../public/shared.js';

// any word that counts three or more people: «три», «трое», «троим», «тройной», «втроём», «третий», «четверо»…
// (wider than the filter in src/voice.js, so a new word for three shows up here first; «трижды» is fine)
const THREE = /(^|[^а-яё])(три|тро[еиймя][а-яё]*|трё[мх]|втро[её]м|трет[а-яё]*|четвер(о|ых|ым|ыми)|вчетвером)([^а-яё]|$)/i;

function setup() {
  const sent = [];
  const edits = [];
  let mid = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts = {}) => { sent.push({ chat, text, opts }); opts.onSent?.(++mid, chat); },
    edit: (chat, messageId, text) => { edits.push(text); }, react: () => {},
  });
  return { game, sent, edits };
}

function pairCat(game, gender = 'f') {
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(chat, 11, { random: true, gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + i);
  return { chat, pet: game.getPet(chat) };
}

test('kitten for two: «на ручки» and «похвала» need two, never a third, and never say «трое»', () => {
  const { game } = setup();
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(chat, 11, { random: true });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + i);
  const pet = game.getPet(chat);
  for (const kind of ['cuddle', 'praise']) {
    for (const stage of [1, 2, 4]) {
      const lines = voice.wantGroups(kind, { ...pet, stage, traits: ['cuddly', 'sleepy', 'neat', 'chatty'] }, { pair: true }).flat();
      assert.ok(lines.length >= 3, `${kind} ${stage}`);
      for (const l of lines) assert.doesNotMatch(l, THREE);
    }
  }
  const w = game.spawnWant(pet, 'cuddle');
  assert.equal(w.need, 2);
  assert.doesNotMatch(w.text, THREE);
  assert.equal(game.respondWant(chat, 11, w.id).done, false);
  assert.equal(game.respondWant(chat, 12, w.id).done, true);
});

test('a pair never hears of three people in any «мяу», whatever the trait and age («Троим отвечу мурчанием»)', () => {
  const { game } = setup();
  const { pet } = pairCat(game);
  assert.equal(Object.keys(TRAITS).length, 8);
  for (const kind of Object.keys(WANTS)) {
    for (const trait of Object.keys(TRAITS)) {
      for (const stage of [1, 2, 4]) {
        const lines = voice.wantGroups(kind, { ...pet, stage, traits: [trait] }, { pair: true }).flat();
        assert.ok(lines.length, `${kind} ${trait} ${stage}`);
        for (const l of lines) assert.doesNotMatch(l, THREE, `${kind} ${trait} ${stage}: ${l}`);
      }
    }
  }
  // a group still has them: the filter is for pairs only
  assert.ok(voice.wantGroups('cuddle', { ...pet, stage: 2, traits: ['aloof'] }).flat().some((l) => THREE.test(l)));
});

test('a pair\'s answered «мяу» never ends with «Три пары рук» or «Мрр в тройном объёме»', () => {
  for (const gender of ['m', 'f']) {
    const { game, edits } = setup();
    const { chat, pet } = pairCat(game, gender);
    assert.equal(pet.gender, gender);
    const realRandom = Math.random;
    Math.random = () => 0.999; // the last line of the list, «Мрр в тройном объёме 💞» before the fix
    try {
      const w = game.spawnWant(pet, 'cuddle');
      game.respondWant(chat, 11, w.id);
      game.respondWant(chat, 12, w.id);
    } finally { Math.random = realRandom; }
    const done = edits.filter((t) => t.includes('✅ Откликнулись'));
    assert.ok(done.length, 'the «мяу» was edited to its end');
    for (const t of done) assert.doesNotMatch(t, THREE, t);
  }
});

test('a group\'s answered «мяу» may still thank three pairs of hands', () => {
  assert.ok(voice.MORE_DONE.cuddle.some((l) => THREE.test(l)));
});

test('the evening zoomies habit calls «вас», not «всех», in a pair', () => {
  const z = HABITS.find((h) => h.id === 'zoomies');
  assert.match(habitName(z, true), /вас/);
  assert.doesNotMatch(habitName(z, true), /всех/);
  assert.match(habitName(z, false), /всех/);
});

test('an old open «мяу» for three in a pair is finished by the two', () => {
  const { game } = setup();
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(chat, 11, { random: true });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + i);
  const now = Date.now();
  game.db.prepare(`INSERT INTO wants (chat_id, pet_id, kind, text, need, created_at, expires_at) VALUES (?, ?, 'cuddle', 'Нужны трое', 3, ?, ?)`)
    .run(chat, game.getPet(chat).id, now, now + 3600e3);
  game.respondWant(chat, 11);
  assert.equal(game.respondWant(chat, 12).done, true);
});

test('the cat answers the chat at most once in 30 min and 6 times a day, whatever people write', () => {
  const { game, sent } = setup();
  game.upsertChat(-1, 'Чат');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.touchMember(-1, { id: 2, first_name: 'Дима' });
  game.createPet(-1, 1, { name: 'Пельмень' });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  const pet = game.getPet(-1);
  pet.traits = ['chatty'];
  pet.sleep_until = 0;
  game.savePet(pet);
  game.rnd = () => 0;
  const replies = () => sent.filter((m) => m.opts.replyTo).length;
  const realNow = Date.now;
  const day = 24 * 3600e3;
  let t = Math.floor(realNow() / day) * day + (9 - config.tzOffset) * 3600e3; // 9:00 game time
  Date.now = () => t;
  try {
    const n = replies();
    game.onChatMessage(-1, { text: 'кис-кис', from: { id: 1 }, message_id: 1 });
    game.onChatMessage(-1, { text: 'мяу', from: { id: 2 }, message_id: 2 });
    t += 5 * 60e3;
    game.onChatMessage(-1, { text: 'кс-кс', from: { id: 2 }, message_id: 3 });
    assert.equal(replies(), n + 1, 'one answer within 30 min');
    for (let i = 0; i < 12; i++) { // 9:05 … 15:17, one game day
      t += 31 * 60e3;
      game.onChatMessage(-1, { text: 'кис-кис', from: { id: 1 }, message_id: 10 + i });
    }
    assert.equal(replies() - n, CHAT_REPLIES_PER_DAY);
  } finally { Date.now = realNow; }
});
