import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, HOUR } from '../src/config.js';
import { GIFTS, GIFT_NOW } from '../src/gifts.js';

// The owner, 1.01 (the designer's idea 35, variant А): «до конца января мы раздаём эти подарки… установи таймер, то, что для
// новых пар там до конца января это в подарок перепадает новогодняя акция, а потом уже нету». A home that gets its living cat
// after the author's «Разослать» finds the same box in the game, with no message in the chat, through 31 January (game time).

const DAY = 24 * HOUR;
const SENT = Date.parse('2027-01-01T07:00:00Z'); // 12:00 game time (UTC+5): the author pressed «Разослать»
const LAST = Date.parse('2027-01-31T18:59:00Z'); // 23:59 on 31 January, game time
const AFTER = Date.parse('2027-01-31T19:01:00Z'); // 00:01 on 1 February, game time

function world() {
  const sent = [];
  let next = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts) => { const id = ++next; sent.push({ chat, id, text }); opts?.onSent?.(id, chat, true); },
    edit: () => {}, react: () => {}, remove: () => {},
  });
  const adopt = (chat, gender, name, { hatch = true } = {}) => {
    game.upsertChat(chat, 'Тестовая группа');
    for (const id of [1, 2]) game.touchMember(chat, { id, first_name: id === 1 ? 'Аня' : 'Боря' });
    game.createPet(chat, 1, { name, gender });
    if (hatch) for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 1 + (i % 2));
    return game.getPet(chat);
  };
  const rows = (chat) => game.db.prepare('SELECT * FROM gifts WHERE chat_id = ?').all(chat);
  const giftMessages = () => sent.filter((m) => m.text.includes('пришёл подарок')); // the adoption has its own messages
  return { game, sent, adopt, rows, giftMessages };
}

test('the campaign runs for new homes through 31 January', () => {
  assert.equal(GIFTS[GIFT_NOW].newHomesUntil, '2027-01-31');
});

test('a home adopted after the mailing finds the box in the game, with no message; opening it gives the things', () => {
  const { game, adopt, rows, giftMessages } = world();
  adopt(-1, 'f', 'Луна');
  game.sendGift(GIFT_NOW, SENT);
  assert.deepEqual(giftMessages().map((m) => m.chat), [-1], 'the mailing: one message, to the home that was there');
  const pet = adopt(-2, 'm', 'Тимоха');
  const view = game.giftView(pet, 1, SENT + DAY);
  assert.deepEqual({ campaign: view.campaign, items: view.items, opened: view.opened }, { campaign: 'ny2027', items: ['winter_frost'], opened: false });
  assert.equal(giftMessages().length, 1, 'nothing more is written to any chat');
  assert.equal(rows(-2).length, 1);
  assert.equal(rows(-2)[0].quiet, 1);
  const r = game.openGift(-2, 1, SENT + DAY + 1000);
  assert.equal(r.first, true);
  assert.ok(game.getPet(-2).items.includes('winter_frost'));
  assert.equal(game.giftView(game.getPet(-2), 1, SENT + DAY + 2000), null, 'seen: the box does not come back');
  game.giftView(game.getPet(-2), 2, SENT + DAY + 3000);
  assert.equal(rows(-2).length, 1, 'one box per home');
});

test('a new pair gets it too; on 31 January at 23:59 yes, at 00:01 on 1 February no more', () => {
  const { game, adopt, rows } = world();
  adopt(-1, 'f', 'Луна');
  game.sendGift(GIFT_NOW, SENT);
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'Аня' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(pair, 11, { name: 'Пуговка', gender: 'f' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(pair, 11 + (i % 2));
  const view = game.giftView(game.getPet(pair), 12, LAST);
  assert.deepEqual(view.items, ['winter_maiden', 'winter_fir']);
  const late = adopt(-3, 'f', 'Ириска');
  assert.equal(game.giftView(late, 1, AFTER), null);
  assert.equal(rows(-3).length, 0, 'after 31 January the campaign is over');
});

test('before the author sends the campaign nothing is given early: the mailing itself finds the home', () => {
  const { game, adopt, rows, giftMessages } = world();
  const pet = adopt(-1, 'f', 'Луна');
  assert.equal(game.giftView(pet, 1, SENT - HOUR), null);
  assert.equal(rows(-1).length, 0);
  game.sendGift(GIFT_NOW, SENT);
  assert.deepEqual(giftMessages().map((m) => m.chat), [-1], 'the home gets its message with the mailing');
});

test('a home that got the mailing gets no second box; a box that hatches later gets it then', () => {
  const { game, adopt, rows } = world();
  adopt(-1, 'f', 'Луна');
  adopt(-3, 'f', 'Коробка', { hatch: false });
  game.sendGift(GIFT_NOW, SENT);
  game.giftView(game.getPet(-1), 1, SENT + DAY);
  game.giftView(game.getPet(-1), 2, SENT + DAY);
  assert.equal(rows(-1).length, 1);
  assert.equal(game.giftView(game.getPet(-3), 1, SENT + DAY), null, 'still a box: nothing yet');
  assert.equal(rows(-3).length, 0);
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-3, 1 + (i % 2));
  assert.ok(game.giftView(game.getPet(-3), 1, SENT + 2 * DAY), 'hatched before February: the box waits');
});
