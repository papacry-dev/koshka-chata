import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { WANTS, g } from '../public/shared.js';

// A pair «на двоих» has exactly two people, so its «мяу» can say whom it waits for (the designer's idea 18, 31.12): the
// half's circle carries the half's name, mine says «ты», who answered «✓ Аня». After my own answer the banner said «нужно
// ещё 1. Позови половинку!» with nothing to press, while the half already had the «мяу» in private (notify writes to both):
// now it says that we wait. People's gender is unknown there: no «откликнулся(ась)», and no name to decline. A group's
// banner stays as it was.

/** The pair «Аня 💞 Дима» (11, 12) and the group -1 (Аня, Дима, Боря), a grown cat of this gender in each. */
function homes(gender, half = 'Дима') {
  let mid = 100;
  const game = new Game(openDb(':memory:'), { notify: (chat, text, opts = {}) => opts.onSent?.(++mid, chat), edit: () => {}, react: () => {} });
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'Аня' });
  game.joinPair(invite, { id: 12, first_name: half });
  game.upsertChat(-1, 'Офис');
  for (const [id, first_name] of [[11, 'Аня'], [12, 'Дима'], [13, 'Боря']]) game.touchMember(-1, { id, first_name });
  for (const chat of [pair, -1]) {
    game.createPet(chat, 11, { name: 'Пуговка', gender });
    for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + i);
    assert.equal(game.getPet(chat).status, 'alive');
  }
  return { game, pair };
}

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const esc = new Function(`${/^const esc = .*$/m.exec(app)[0]}\nreturn esc;`)();
/** app.js's own wantBanner (with HOME_WORDS and the helpers next to it) on this state, as render() puts it on the page. */
function banner(state) {
  const from = app.indexOf('const HOME_WORDS = {');
  const to = app.indexOf('\n}\n', app.indexOf('function wantBanner(')) + 2;
  assert.ok(from > 0 && to > from, 'HOME_WORDS … wantBanner in public/app.js');
  const wantBanner = new Function('S', 'WANTS', 'esc', 'fmtLeft', `${app.slice(from, to)}\nreturn wantBanner;`)({ state }, WANTS, esc, () => '44 мин');
  return g(state.pet.gender, wantBanner(state.pet));
}
/** The circles after the time left: «✓ Аня» answered, «(Дима)» still waited for, «()» an empty circle with no name. */
const circles = (html) => [...html.matchAll(/<span class="(wb-who|wb-slot)( named)?"[^>]*>([^<]*)<\/span>/g)].map(([, cls, , t]) => (cls === 'wb-who' ? t : `(${t})`));
/** The line under the «мяу» after my own answer, or null when the button is there instead. */
const line = (html) => (/<div class="center muted"[^>]*>([^<]*)<\/div>/.exec(html)?.[1] ?? null);
const button = (html) => /data-a="want"/.test(html);

test('a pair\'s «мяу» says by id and name whom it still waits for; a group\'s and a «мяу» for one do not', () => {
  const { game, pair } = homes('f');
  const w = game.spawnWant(game.getPet(pair), 'cuddle');
  assert.equal(w.need, 2, 'two people in a pair');
  assert.deepEqual(game.state(pair, 11).pet.want.waitingFor, [{ id: 11, name: 'Аня' }, { id: 12, name: 'Дима' }]);
  game.respondWant(pair, 11, w.id);
  for (const me of [11, 12]) assert.deepEqual(game.state(pair, me).pet.want.waitingFor, [{ id: 12, name: 'Дима' }], `seen by ${me}`);

  const gw = game.spawnWant(game.getPet(-1), 'cuddle');
  game.respondWant(-1, 11, gw.id);
  assert.equal('waitingFor' in game.state(-1, 11).pet.want, false, 'a group: the payload as it was');

  game.db.prepare(`UPDATE wants SET status = 'failed' WHERE chat_id = ?`).run(pair);
  game.spawnWant(game.getPet(pair), 'food');
  assert.equal('waitingFor' in game.state(pair, 11).pet.want, false, 'one answer is enough: nobody in particular to wait for');
});

test('the pair\'s circles: the half by name, mine «ты»; after my answer «✓ Аня» and «ждём половинку», on a tom and on a she-cat', () => {
  for (const gender of ['m', 'f']) {
    const { game, pair } = homes(gender);
    const w = game.spawnWant(game.getPet(pair), 'cuddle');
    const anya = () => banner(game.state(pair, 11)), dima = () => banner(game.state(pair, 12));

    assert.deepEqual(circles(anya()), ['(ты)', '(Дима)'], `${gender}: nobody yet, Аня sees`);
    assert.deepEqual(circles(dima()), ['(Аня)', '(ты)'], `${gender}: nobody yet, Дима sees`);
    assert.ok(button(anya()) && button(dima()), 'both may answer');

    game.respondWant(pair, 11, w.id);
    assert.deepEqual(circles(anya()), ['✓ Аня', '(Дима)'], `${gender}: Аня answered, she sees`);
    assert.equal(line(anya()), '✅ Ты уже тут · ждём половинку');
    assert.ok(!button(anya()));
    assert.deepEqual(circles(dima()), ['✓ Аня', '(ты)'], `${gender}: Аня answered, Дима sees`);
    assert.equal(line(dima()), null);
    assert.ok(button(dima()), 'Дима still may answer');

    for (const html of [anya(), dima()]) {
      assert.doesNotMatch(html, /Позови|\(ась\)|[{}]/, 'nothing to call, no gendered word about the person, no raw forms');
      assert.ok(html.includes(g(gender, game.state(pair, 11).pet.want.text)), 'the cat\'s own line');
    }
    game.respondWant(pair, 12, w.id);
    assert.equal(banner(game.state(pair, 11)), '', 'both answered: the «мяу» is done');
  }
});

test('a group\'s banner stays as it was: names without ✓, empty circles, «нужно ещё 2. Позови чат!»', () => {
  const { game } = homes('f');
  const w = game.spawnWant(game.getPet(-1), 'cuddle');
  assert.deepEqual(circles(banner(game.state(-1, 11))), ['()', '()', '()']);
  game.respondWant(-1, 11, w.id);
  const mine = banner(game.state(-1, 11)), boris = banner(game.state(-1, 13));
  assert.deepEqual(circles(mine), ['Аня', '()', '()']);
  assert.equal(line(mine), '✅ Ты откликнулся(ась) — нужно ещё 2. Позови чат!');
  assert.deepEqual(circles(boris), ['Аня', '()', '()']);
  assert.ok(button(boris));
  assert.doesNotMatch(mine + boris, /named|wb-pair|✓/);
  assert.match(mine, /<div class="wb-meta">/);
  assert.equal((mine.match(/<span class="wb-slot" aria-hidden="true"><\/span>/g) || []).length, 2);
});

test('a long or odd name of the half: whole and escaped in the circle; on the screen half a row at most, cut with «…»', () => {
  const long = 'Константин <Костя> Константинопольский';
  const { game, pair } = homes('m', long);
  const w = game.spawnWant(game.getPet(pair), 'praise');
  game.respondWant(pair, 11, w.id);
  const html = banner(game.state(pair, 11));
  assert.deepEqual(circles(html), ['✓ Аня', `(${esc(long)})`]);
  assert.match(html, /<div class="wb-meta wb-pair">/);

  const css = readFileSync(new URL('../public/room.css', import.meta.url), 'utf8');
  const rule = (sel) => new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[2] ?? '';
  for (const p of [/overflow: hidden/, /text-overflow: ellipsis/, /white-space: nowrap/]) assert.match(rule('.want-banner .wb-slot.named'), p);
  assert.match(rule('.want-banner .wb-pair > .wb-who, .want-banner .wb-pair > .wb-slot'), /max-width: calc\(50% - 3px\)/, 'the time and a name share a row');
  assert.match(rule('.want-banner .wb-head > div'), /min-width: 0/, 'a nowrap name does not push the banner wider than the screen');
});
