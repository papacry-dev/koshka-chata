import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, HOUR } from '../src/config.js';
import { GIFTS, GIFT_NOW } from '../src/gifts.js';

// The owner, 31.12: some sets are a gift. One message per home «🎁 Для вашего кота|вашей кошечки пришёл подарок!» with a
// button into the game; there a box: the first one opens it for the cat, anyone later sees it once, nothing twice.

/** Homes: a group with a cat (-1), a group with a tom (-2), a box not opened (-3), a cat in a group the bot left (-4),
 *  a gone cat (-5), a pair with a tom. notify answers with message ids 101, 102…; remove is recorded. */
function world() {
  const sent = [], removed = [];
  let next = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts) => { const id = ++next; sent.push({ chat, id, text, opts }); opts.onSent?.(id, chat, true); },
    edit: () => {}, react: () => {},
    remove: (chat, id) => removed.push([chat, id]),
  });
  const adopt = (chat, gender, name) => {
    game.upsertChat(chat, 'Тестовая группа');
    for (const id of [1, 2]) game.touchMember(chat, { id, first_name: id === 1 ? 'Мурка' : 'Барсик' });
    game.createPet(chat, 1, { name, gender });
    for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 1 + (i % 2));
  };
  adopt(-1, 'f', 'Луна');
  adopt(-2, 'm', 'Тимоха');
  game.upsertChat(-3, 'Тестовая группа'); game.touchMember(-3, { id: 1, first_name: 'Мурка' }); game.createPet(-3, 1, { name: 'Коробка', gender: 'f' });
  adopt(-4, 'f', 'Соня'); game.setBotActive(-4, false);
  adopt(-5, 'm', 'Ушёл'); game.db.prepare(`UPDATE pets SET status = 'gone', gone_at = ? WHERE chat_id = -5`).run(Date.now());
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'Мурка' });
  game.joinPair(invite, { id: 12, first_name: 'Барсик' });
  game.createPet(pair, 11, { name: 'Пушок', gender: 'm' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(pair, 11 + (i % 2));
  game.db.exec('DELETE FROM posts');
  sent.length = 0; removed.length = 0;
  return { game, pair, sent, removed };
}

test('the campaign: кошки get Снегурочка and Ёлочка, коты Дед Мороз; only living cats whose bot is there', () => {
  const { game, pair } = world();
  assert.equal(GIFT_NOW, 'ny2027');
  assert.deepEqual(GIFTS.ny2027.items, { f: ['winter_maiden', 'winter_fir'], m: ['winter_frost'] });
  const c = game.giftCampaign();
  assert.deepEqual(c.items, { f: ['Снегурочка', 'Ёлочка'], m: ['Дед Мороз'] });
  assert.deepEqual(c.homes, { f: 1, m: 2, quiet: 0 }, 'the box, the home the bot left and the gone cat are not counted');
  assert.deepEqual(game.giftHomes().map((h) => h.chat_id).sort((a, b) => b - a), [-1, -2, pair]);
  assert.equal(c.sent, 0);
});

test('sending: one message per home with the button into the game, both private chats of a pair; twice sends nothing', () => {
  const { game, pair, sent } = world();
  const r = game.sendGift(GIFT_NOW);
  assert.equal(r.justSent, 3);
  assert.equal(r.sent, 3);
  assert.deepEqual(sent.map((m) => m.chat).sort((a, b) => b - a), [-1, -2, 11, 12].sort((a, b) => b - a));
  const text = Object.fromEntries(sent.map((m) => [m.chat, m.text]));
  assert.equal(text[-1], '🎁 Для вашей кошечки пришёл подарок!');
  assert.equal(text[-2], '🎁 Для вашего кота пришёл подарок!');
  assert.equal(text[11], '🎁 Для вашего кота пришёл подарок!');
  for (const m of sent) {
    assert.equal(m.opts.link, '🎁 Открыть подарок', 'the button opens the game in that home');
    assert.equal(m.opts.moment.kind, 'gift', 'a picture: the cat with a wrapped present');
  }
  assert.equal(sent.find((m) => m.chat === 11).opts.linkChat, pair);
  const again = game.sendGift(GIFT_NOW);
  assert.equal(again.justSent, 0);
  assert.equal(sent.length, 4, 'a second press sends nothing');
  assert.equal(game.giftCampaign().sent, 3);
  // a kitten adopted after the sending does not get the old campaign by a second press either
  game.upsertChat(-6, 'Тестовая группа');
  for (const id of [1, 2]) game.touchMember(-6, { id, first_name: id === 1 ? 'Мурка' : 'Барсик' });
  game.createPet(-6, 1, { name: 'Новенькая', gender: 'f' }); for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-6, 1 + (i % 2));
  assert.equal(game.getPet(-6).status, 'alive');
  const n = sent.length; // the kitten's own «теперь дома»
  game.sendGift(GIFT_NOW);
  assert.equal(sent.length, n);
  assert.equal(game.giftCampaign().sent, 3);
});

test('«🔕 молчать»: no message to that home, its box waits in the game and opens as everywhere', () => {
  const { game, sent } = world();
  game.upsertChat(-7, 'Тестовая группа');
  for (const id of [1, 2]) game.touchMember(-7, { id, first_name: id === 1 ? 'Мурка' : 'Барсик' });
  game.createPet(-7, 1, { name: 'Тишка', gender: 'f' }); for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-7, 1 + (i % 2));
  game.db.prepare(`UPDATE chats SET freq = 'pause' WHERE chat_id = -7`).run();
  sent.length = 0;
  assert.equal(game.giftCampaign().homes.quiet, 1);
  const r = game.sendGift(GIFT_NOW);
  assert.equal(r.justSent, 4, 'the quiet home is in the campaign');
  assert.equal(r.silent, 1);
  assert.ok(!sent.some((m) => m.chat === -7), 'but gets no message');
  assert.equal(sent.length, 4, 'the others do: -1, -2 and both people of the pair');
  const view = game.giftView(game.getPet(-7), 1);
  assert.deepEqual([view.opened, view.items], [false, GIFTS[GIFT_NOW].items.f]);
  assert.equal(game.openGift(-7, 1).first, true);
  for (const id of GIFTS[GIFT_NOW].items.f) assert.ok(game.getPet(-7).items.includes(id));
});

// The owner, 31.12: «автоудаление сообщений через 3 часа — не работает»: the gift's message waited 46 hours for the opening.
test('the message is past the daily ration and leaves after 3 hours like every post, opened or not; the box waits in the game', () => {
  const { game, sent, removed } = world();
  for (let i = 0; i < 6; i++) game.notify(-1, 'мяу', {}); // the day's extra posts are spent
  sent.length = 0;
  const t = Date.now();
  game.sendGift(GIFT_NOW, t);
  const id = sent.find((m) => m.chat === -1).id;
  assert.ok(id, 'kind always: sent although the ration is spent');
  const gone = () => removed.filter(([, m]) => m === id);
  game.removeOldPosts(t + 3 * HOUR - 60e3);
  assert.deepEqual(gone(), [], 'two hours 59 minutes: still there');
  game.removeOldPosts(t + 3 * HOUR + 60e3);
  assert.deepEqual(gone(), [[-1, id]], 'not opened, gone all the same');
  assert.ok(game.giftView(game.getPet(-1), 2, t + 4 * HOUR), 'the box still waits in the game');
});

test('a gift message sent when it waited 46 hours leaves by the 3-hour rule after a restart', () => {
  const { game, sent, removed } = world();
  const t = Date.now() - 5 * HOUR; // sent five hours ago
  game.sendGift(GIFT_NOW, t);
  const id = sent.find((m) => m.chat === -1).id;
  game.db.prepare('UPDATE posts SET remove_at = ? WHERE message_id = ?').run(t + 46 * HOUR, id); // the old rule
  const again = new Game(game.db, { remove: (chat, m) => removed.push([chat, m]) }); // the new version starts
  again.removeOldPosts(Date.now() + 60e3);
  assert.deepEqual(removed.filter(([, m]) => m === id), [[-1, id]]);
});

test('opened soon, late or not at all, the message leaves 3 hours after it was sent', () => {
  const { game, sent, removed } = world();
  const t = Date.now();
  game.sendGift(GIFT_NOW, t);
  const ids = sent.map((m) => [m.chat, m.id]);
  assert.ok(ids.length >= 3, 'two groups and both private chats of the pair');
  game.openGift(-1, 2, t + 60e3); // opened in a minute
  game.removeOldPosts(t + 2 * HOUR);
  assert.deepEqual(removed, []);
  game.removeOldPosts(t + 3 * HOUR + 60e3);
  assert.deepEqual([...removed].sort(), [...ids].sort(), 'every home, opened or not');
  game.openGift(-2, 1, t + 5 * HOUR); // opened later: nothing more to delete
  game.removeOldPosts(t + 5 * HOUR + 60e3);
  assert.equal(removed.length, ids.length);
});

test('opening: the first one gives the things (not put on), a later one sees who opened it once and gets nothing more', () => {
  const { game } = world();
  game.sendGift(GIFT_NOW);
  let st = game.state(-1, 1);
  assert.deepEqual(st.gift, { campaign: 'ny2027', title: 'Новогодний подарок', items: ['winter_maiden', 'winter_fir'], opened: false, by: null });
  assert.deepEqual(game.state(-1, 2).gift.opened, false, 'everyone in the home sees the box');
  const before = game.getPet(-1);
  const r = game.openGift(-1, 2);
  assert.deepEqual(r, { first: true, items: ['winter_maiden', 'winter_fir'], by: null });
  let pet = game.getPet(-1);
  assert.deepEqual(pet.items.slice(-2), ['winter_maiden', 'winter_fir']);
  assert.deepEqual(pet.equipped, before.equipped, '«👗 Надеть» puts one on, opening does not');
  assert.equal(game.state(-1, 2).gift, null, 'the opener has seen it');
  st = game.state(-1, 1);
  assert.deepEqual(st.gift, { campaign: 'ny2027', title: 'Новогодний подарок', items: ['winter_maiden', 'winter_fir'], opened: true, by: 'Барсик' });
  const later = game.openGift(-1, 1);
  assert.deepEqual(later, { first: false, items: ['winter_maiden', 'winter_fir'], by: 'Барсик' });
  assert.deepEqual(game.openGift(-1, 2).first, false, 'a second tap grants nothing');
  pet = game.getPet(-1);
  assert.equal(pet.items.filter((id) => id === 'winter_maiden').length, 1);
  assert.equal(pet.items.filter((id) => id === 'winter_fir').length, 1);
  assert.equal(game.state(-1, 1).gift, null, 'seen once');
  game.equip(-1, 1, 'winter_fir', true);
  assert.equal(game.getPet(-1).equipped.body, 'winter_fir', 'a gift is worn like a bought thing');
  assert.equal(game.giftCampaign().opened, 1);
  assert.equal(game.db.prepare(`SELECT COUNT(*) n FROM actions WHERE kind = 'gift'`).get().n, 1);
});

test('a tom gets Дед Мороз; no gift where none was sent; the gift follows the cat, not the box or a stranger', () => {
  const { game, pair } = world();
  assert.throws(() => game.openGift(-1, 1), /Подарка нет/, 'not sent yet');
  game.sendGift(GIFT_NOW);
  assert.deepEqual(game.openGift(pair, 12).items, ['winter_frost']);
  assert.ok(game.getPet(pair).items.includes('winter_frost'));
  assert.equal(game.state(-3, 1).gift ?? null, null, 'a box gets nothing');
  assert.throws(() => game.openGift(-3, 1), /Нет кошки/);
});
