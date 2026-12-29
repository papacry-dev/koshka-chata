import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game, GameError } from '../src/game.js';
import { config, HOUR, DAY } from '../src/config.js';
import { createIO, checkGroupAdmin } from '../src/bot.js';
import { log } from '../src/log.js';
import { createTelemetry } from '../src/telemetry.js';
import { PAIR_BASE } from '../src/util.js';

const MIN = 60e3;

function setup() {
  const sent = [];
  const edits = [];
  let mid = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts = {}) => { sent.push({ chat, text, opts, id: ++mid }); opts.onSent?.(mid, chat); },
    edit: (chat, messageId, text, opts = {}) => edits.push({ chat, messageId, text, opts }),
    react: () => {},
    remove: () => {},
  });
  const mk = (chatId, { name = 'Пельмень', gender = 'f' } = {}) => {
    game.upsertChat(chatId, `Чат ${chatId}`);
    game.touchMember(chatId, { id: 1, first_name: 'Маша' });
    game.touchMember(chatId, { id: 2, first_name: 'Дима' });
    game.createPet(chatId, 1, { name, gender, look: { fur: '#f39a4c' } });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chatId, i);
    return game.getPet(chatId);
  };
  return { game, sent, edits, mk };
}

/** A whole game day of minute ticks from 9:00 in the chosen mode; every «мяу» is answered at once, so the next one may come. */
function liveDay(t, mode) {
  const { game, sent, mk } = setup();
  const d = new Date(Date.now() + DAY + config.tzOffset * HOUR);
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 9) - config.tzOffset * HOUR; // tomorrow 09:00 game time
  let now = start;
  t.mock.method(Date, 'now', () => now);
  mk(-1);
  game.setChatFreq(-1, mode, { admin: true });
  game.rnd = () => 0.5;
  sent.length = 0;
  for (; now < start + 14 * HOUR; now += 60e3) {
    const pet = game.getPet(-1, now);
    Object.assign(pet, { hunger: 50, mood: 50, clean: 80, energy: 80, health: 90, sleep_until: 0 }); game.savePet(pet);
    game.lifeTick(game.getChat(-1), game.getPet(-1, now), now, 9 + Math.floor((now - start) / HOUR));
    const w = game.openWant(-1);
    if (w) game.db.prepare(`UPDATE wants SET status = 'done' WHERE id = ?`).run(w.id);
  }
  const wants = game.db.prepare('SELECT COUNT(*) n FROM wants WHERE chat_id = -1').get().n;
  return { game, sent, wants, meows: sent.filter((m) => m.opts.kind === 'want').length };
}

test('the cat asks 3 times a day in every mode; the chat hears 3 «мяу» (normal), 1 (daily) or none (pause)', (t) => {
  const normal = liveDay(t, 'normal');
  assert.equal(normal.wants, 3);
  assert.equal(normal.meows, 3);
  assert.ok(normal.sent.length <= 4, `posted ${normal.sent.length} times`);
  t.mock.restoreAll();
  const daily = liveDay(t, 'daily');
  assert.equal(daily.wants, 3, 'the other two live only in the game');
  assert.equal(daily.meows, 1);
  assert.equal(daily.sent.length, 1);
  t.mock.restoreAll();
  const pause = liveDay(t, 'pause');
  assert.equal(pause.wants, 3);
  assert.equal(pause.sent.length, 0, 'not a word in the chat');
});

test('the ration of each mode; kind: always and answers to people still go out', () => {
  const { game, mk } = setup();
  mk(-1);
  assert.deepEqual(game.postsLeft(-1), { total: 4, want: 3, extra: 1 }, 'normal: as before');
  game.setChatFreq(-1, 'daily', { admin: true });
  assert.deepEqual(game.postsLeft(-1), { total: 1, want: 1, extra: 0 });
  assert.equal(game.notify(-1, 'шалость'), false, 'no news in daily');
  assert.equal(game.canPost(-1, 'want'), true);
  game.setChatFreq(-1, 'pause', { admin: true });
  assert.deepEqual(game.postsLeft(-1), { total: 0, want: 0, extra: 0 });
  assert.equal(game.canPost(-1, 'want'), false);
  assert.equal(game.notify(-1, 'шалость'), false);
  assert.equal(game.notify(-1, 'подарок', { kind: 'extra' }), false);
  assert.equal(game.notify(-1, 'заболела', { kind: 'always' }), true, 'rare important events pass in pause');
  assert.equal(game.notify(-1, 'Мяу?', { replyTo: 5 }), true, 'an answer to someone who called her');
  assert.equal(game.state(-1, 1).freq.sent, 0, 'neither takes from the ration');
  game.setChatFreq(-1, 'normal', { admin: true });
  assert.deepEqual(game.postsLeft(-1), { total: 4, want: 3, extra: 1 });
});

test('switching mid-day: the «мяу» already started count toward the 3 a day, heard or not', () => {
  const { game, sent, mk } = setup();
  mk(-1);
  game.setChatFreq(-1, 'pause', { admin: true });
  const close = () => game.db.prepare(`UPDATE wants SET status = 'done' WHERE chat_id = -1 AND status = 'open'`).run();
  assert.ok(game.spawnWant(game.getPet(-1), 'food')); close();
  assert.ok(game.spawnWant(game.getPet(-1), 'play')); close();
  game.setChatFreq(-1, 'normal', { admin: true });
  sent.length = 0;
  assert.ok(game.spawnWant(game.getPet(-1), 'food'), 'the third one, and the chat hears it');
  assert.equal(sent.filter((m) => m.opts.kind === 'want').length, 1);
  close();
  assert.equal(game.spawnWant(game.getPet(-1), 'food'), null, 'no fourth');
  assert.equal(game.state(-1, 1).freq.sent, 1);
});

test('a «мяу» the chat did not hear lives in the game: shown, answered from the app, expires quietly', () => {
  const { game, sent, edits, mk } = setup();
  mk(-1);
  game.setChatFreq(-1, 'pause', { admin: true });
  sent.length = 0;
  const w = game.spawnWant(game.getPet(-1), 'food');
  assert.ok(w);
  assert.equal(sent.length, 0);
  const row = game.db.prepare('SELECT message_id, messages FROM wants WHERE id = ?').get(w.id);
  assert.deepEqual([row.message_id, row.messages], [null, '[]'], 'no message in the chat');
  assert.equal(game.state(-1, 1).pet.want.id, w.id, 'the banner on the cat screen');
  const coins = game.getPet(-1).coins;
  const r = game.act(-1, 2, 'feed');
  assert.equal(r.want.done, true, 'feeding in the app answers it');
  assert.ok(game.getPet(-1).coins > coins);
  assert.equal(edits.length, 0, 'nothing to edit');

  const w2 = game.spawnWant(game.getPet(-1), 'cuddle'); // needs three: nobody comes
  game.respondWant(-1, 1, w2.id, { viaApp: true });
  assert.doesNotThrow(() => game.tick(Date.now() + 2 * HOUR));
  assert.equal(game.db.prepare('SELECT status FROM wants WHERE id = ?').get(w2.id).status, 'failed');
  assert.ok(game.getPet(-1).offended_until > Date.now(), 'she is offended as usual');
  assert.equal(edits.length, 0);
  assert.equal(sent.length, 0, 'the chat heard nothing all along');
});

test('a quiet «мяу» stays out of the weekly report\'s «мяу» sent to the chat', () => {
  const db = openDb(':memory:');
  const game = createTelemetry(db, { enabled: true }).instrument(new Game(db, { notify: () => {} }));
  game.upsertChat(-1, 'A');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.createPet(-1, 1, { name: 'Пельмень', look: { fur: '#f39a4c' } });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  const close = () => db.prepare(`UPDATE wants SET status = 'done' WHERE status = 'open'`).run();
  game.spawnWant(game.getPet(-1), 'food'); close();
  game.setChatFreq(-1, 'pause', { admin: true });
  game.spawnWant(game.getPet(-1), 'play');
  assert.deepEqual(db.prepare(`SELECT name FROM events WHERE name LIKE 'meow%' ORDER BY id`).all().map((e) => e.name), ['meow_sent', 'meow_quiet']);
});

test('only the group\'s admin changes the mode; the chat gets one line outside the ration', () => {
  const { game, sent, mk } = setup();
  mk(-1);
  sent.length = 0;
  assert.throws(() => game.setChatFreq(-1, 'pause', { admin: false }), /Менять может только админ группы/);
  assert.throws(() => game.setChatFreq(-1, 'pause'), /только админ/);
  assert.equal(game.chatFreq(-1), 'normal');
  assert.throws(() => game.setChatFreq(-1, 'loud', { admin: true }), GameError);
  assert.equal(sent.length, 0);

  const r = game.setChatFreq(-1, 'pause', { admin: true });
  assert.equal(game.chatFreq(-1), 'pause');
  assert.deepEqual(sent.map((m) => m.text), ['🔕 Пельмень будет молчать в чате — зовите её в игре']);
  assert.equal(r.said, sent[0].text);
  assert.equal(sent[0].opts.kind, 'always');
  assert.equal(sent[0].opts.plain, true, 'one line, no picture');
  assert.deepEqual(game.setChatFreq(-1, 'pause', { admin: true }), { changed: false, said: null }, 'the same mode: nothing new');
  assert.equal(sent.length, 1);
  game.db.prepare(`DELETE FROM kv WHERE k LIKE 'freq_line:%'`).run();
  game.setChatFreq(-1, 'daily', { admin: true });
  game.db.prepare(`DELETE FROM kv WHERE k LIKE 'freq_line:%'`).run();
  game.setChatFreq(-1, 'normal', { admin: true });
  assert.deepEqual(sent.slice(1).map((m) => m.text), ['🌙 Пельмень будет писать раз в день', '🔔 Пельмень снова пишет в чат']);
  assert.equal(game.state(-1, 1).freq.sent, 0, 'the lines took nothing from the ration');
});

test('a кот stays a кот in the line', () => {
  const { game, sent, mk } = setup();
  mk(-2, { name: 'Барсик', gender: 'm' });
  sent.length = 0;
  game.setChatFreq(-2, 'pause', { admin: true });
  assert.equal(sent[0].text, '🔕 Барсик будет молчать в чате — зовите его в игре');
});

test('a change soon after edits the line instead of adding another', () => {
  const { game, sent, edits, mk } = setup();
  mk(-1);
  sent.length = 0;
  const now = Date.now();
  game.setChatFreq(-1, 'pause', { admin: true, now });
  game.setChatFreq(-1, 'normal', { admin: true, now: now + 5 * MIN });
  assert.equal(sent.length, 1);
  assert.deepEqual(edits.map((e) => [e.messageId, e.text]), [[sent[0].id, '🔔 Пельмень снова пишет в чат']]);
  game.setChatFreq(-1, 'daily', { admin: true, now: now + 2 * HOUR });
  assert.equal(sent.length, 2, 'later — a new line');
  assert.equal(sent[1].text, '🌙 Пельмень будет писать раз в день');
});

test('state: the mode, today\'s posts and whether this player is the group\'s admin; a pair has none of it', () => {
  const { game, mk } = setup();
  mk(-1);
  game.rememberGroupAdmin(-1, 1, true);
  assert.deepEqual(game.state(-1, 1).freq, { mode: 'normal', sent: 0, limit: 4, admin: true });
  assert.equal(game.state(-1, 2).freq.admin, false);
  game.spawnWant(game.getPet(-1), 'food');
  assert.equal(game.state(-1, 2).freq.sent, 1);
  game.setChatFreq(-1, 'daily', { admin: true });
  assert.deepEqual(game.state(-1, 1).freq, { mode: 'daily', sent: 1, limit: 1, admin: true });
  game.rememberGroupAdmin(-1, 1, false);
  assert.equal(game.state(-1, 1).freq.admin, false, 'no longer an admin');

  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.rememberGroupAdmin(chat, 11, true);
  assert.equal(game.state(chat, 11).freq, null);
  assert.throws(() => game.setChatFreq(chat, 'pause', { admin: true }), GameError);
});

test('the admin check asks Telegram: only the creator and administrators', async (t) => {
  const sink = log.sink;
  log.sink = () => {};
  t.after(() => { log.sink = sink; });
  for (const [status, ok] of [['creator', true], ['administrator', true], ['member', false], ['restricted', false], ['left', false]]) {
    assert.equal(await checkGroupAdmin(-1, 5, async () => ({ status })), ok, status);
  }
  assert.equal(await checkGroupAdmin(-1, 5, async () => { throw new Error('chat not found'); }), false);
  assert.equal(await checkGroupAdmin(PAIR_BASE - 1, 5, async () => ({ status: 'creator' })), false, 'a pair has no admins');
});

test('the line about the mode goes as plain text, without the cat\'s picture', async (t) => {
  const token = config.botToken;
  config.botToken = 'test';
  t.after(() => { config.botToken = token; });
  const calls = [];
  let drawn = 0;
  let game;
  const io = createIO(() => game, {
    render: async () => { drawn++; return Buffer.from('png'); },
    sticker: async () => Buffer.from('webp'),
    wait: async () => {},
    api: async (method, params) => { calls.push({ method, params: params instanceof FormData ? Object.fromEntries(params) : params }); return { message_id: calls.length }; },
  });
  game = new Game(openDb(':memory:'), io);
  game.upsertChat(-1, 'A');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.createPet(-1, 1, { name: 'Пельмень', gender: 'f', look: { fur: '#f39a4c' } }); // the line below says «её»: not a random sex
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  const idle = () => new Promise((r) => setTimeout(r, 20));
  await idle();
  calls.length = 0;
  drawn = 0;
  game.setChatFreq(-1, 'pause', { admin: true });
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendMessage']);
  assert.equal(drawn, 0);
  assert.equal(calls[0].params.text, '🔕 Пельмень будет молчать в чате — зовите её в игре');
  game.setChatFreq(-1, 'normal', { admin: true });
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendMessage', 'editMessageText'], 'a change soon after edits the line');
  assert.equal(calls[1].params.message_id, 1);
});
