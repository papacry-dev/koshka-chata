// Mini-games: each one from «🏅 Мои рекорды» (one tap on its row, idea 26; «540 ▾» opens the records and «▶ Играть»), the
// countdown with the rules, the end with a score (the game's own finish() is reached through a seam added to games.js in the
// QA browser only), the result sheet (coin steps, «+N мурр», records), «🔁 Ещё раз», «📣 Похвастаться», the weekly top with
// «👥 Группы · 💞 Пары», «· всё в зачёт» where a player's points go to the chat whole.
import { adopt, sql } from '../lib/seed.mjs';
import { GAMES, PLAY_GAMES } from '../../../public/shared.js';

/** games.js as served, with finish() of the running game reachable as window.__qaFinish(score) (its options stay as they are). */
const seam = (src) => {
  const out = src.replace('const finish = (score', 'const finish = window.__qaFinish = (score');
  if (out === src) throw new Error('games.js: не нашёл finish() для шва QA');
  return out;
};

async function play(t, p, game, score, { minSec }) {
  await p.tap(`.game-item[data-game=${game}] .game-row`); // the row itself plays: one tap, like the tile on «Кошка»
  await p.waitFor('.game-overlay');
  await p.waitFor('.game-overlay .countdown', { timeout: 4e3 }).catch(() => {});
  await p.audit(`${game}: отсчёт и правила`, {});
  // the server takes a score only after the game's least time (minSec): wait it out, as a real game would last
  await t.sleep(Math.max(3200, (minSec || 0) * 1000 + 300));
  await p.ev((s) => window.__qaFinish(s), score);
  await p.waitFor('#sheet:not(.hidden) .result-big', { timeout: 8e3 });
  return p.sheetText();
}

export default {
  title: 'Мини-игры: каждая до конца, лист результата (монеты, мурр, рекорды), «Ещё раз», «Похвастаться», турнир и лиги',
  async run(t) {
    const chat = t.chat();
    const st = await adopt(t, chat, { a: [601, 'Аня'], b: [602, 'Боря'], gender: 'f', name: 'Мурка' });
    sql(t.server, 'UPDATE pets SET traits = ? WHERE chat_id = ?', '["cuddly","neat"]', chat); // not «Игривая»: coins without ×1.5
    const p = await t.player({ uid: 601, name: 'Аня', chat, width: 320 });
    p.patch.set('/games.js', seam);
    await p.open();
    await p.waitFor('.live-room.ready', { timeout: 10e3 });

    await t.step('вкладка «Игры»', async () => {
      await p.tap('[data-a=tab][data-v=games]');
      await p.waitFor('.my-games .game-item');
      await p.audit('игры', { gender: st.pet.gender });
      const n = await p.ev(() => document.querySelectorAll('.my-games .game-item').length);
      t.check(n === Object.keys(PLAY_GAMES).length, `в «Моих рекордах» все ${Object.keys(PLAY_GAMES).length} игр, а видно ${n}`, p);
      // nobody played this week: «—», not «0»; the sum is the week's; no «всё в зачёт» on every game, no button in the card
      const pts = await p.ev(() => [...document.querySelectorAll('.my-games .gi-rec .pts')].map((e) => e.textContent).join());
      t.check(pts === Object.keys(PLAY_GAMES).map(() => '—').join(), `не сыгранные на неделе игры: «—», а видно ${pts}`, p);
      t.check(await p.has('.my-games .mg-sum', 'за неделю'), 'под суммой «за неделю»', p);
      t.check(!(await p.has('.gi-free')) && !(await p.has('.tour-go')), 'никто не играл: ни «всё в зачёт», ни кнопки в карточке турнира', p);
    });

    const scores = { match3: 900, catch: 450, laser: 650 };
    for (const [game, def] of Object.entries(PLAY_GAMES)) {
      await t.step(`${def.name}`, async () => {
        const text = await play(t, p, game, scores[game], def);
        await p.audit(`${game}: результат`, { gender: 'f' });
        const r = await t.api(601, 'Аня')(`/api/state?chat=${chat}`);
        t.check(/мурр/.test(text), `${game}: на листе результата нет «+N мурр»: ${text.slice(0, 200)}`, p);
        t.check(/Рекорды группы/.test(text), `${game}: на листе нет рекордов группы`, p);
        t.check(!/NaN|undefined/.test(text), `${game}: NaN/undefined на листе`, p);
        t.check(r.me.limits.games >= 0, 'лимит игр с наградой', p);
        await p.closeSheet();
        await p.waitFor(`.game-item.open[data-game=${game}]`, { timeout: 4e3 }).catch(() => t.check(false, `${game}: после игры её строка не осталась открытой`, p));
      });
    }

    await t.step('«Ещё раз» и «Похвастаться»', async () => {
      const text = await play(t, p, 'catch', 300, GAMES.catch);
      t.check(/награды завтра|с наградой ещё 0|с наградой ещё/.test(text), `после 4 игр строка наград: ${text.slice(-160)}`, p);
      await p.opened(); await p.toasts();
      await p.tap('#sheet [data-x=share]');
      await t.sleep(500);
      const shared = [...await p.opened(), ...await p.toasts()];
      t.check(shared.length, '«Похвастаться» ничего не сделал (ни окна, ни тоста)', p);
      t.note(`«Похвастаться» без бота: ${shared.join(' | ')}`);
      await p.tap('#sheet [data-x=again]');
      await p.waitFor('.game-overlay');
      await p.tap('.game-close');
      await p.waitFor('.game-overlay', { gone: true, timeout: 3e3 }).catch(() => t.check(false, '✕ не закрыл игру', p));
      await p.audit('после выхода из игры', { gender: 'f' });
    });

    await t.step('аккордеон: «▾» справа, открыта одна игра', async () => {
      await p.tap('.game-item[data-game=laser] .gi-rec');
      await t.sleep(300);
      await p.tap('.game-item[data-game=catch] .gi-rec');
      await t.sleep(300);
      const open = await p.ev(() => [...document.querySelectorAll('.game-item.open')].map((e) => e.dataset.game));
      t.check(open.length === 1 && open[0] === 'catch', `открыта одна игра: ${open.join(',')}`, p);
      t.check(!(await p.has('.game-overlay')), '«▾» открывает рекорды, а не игру', p);
      await p.tap('.game-item[data-game=catch] .gi-rec');
      await t.sleep(300);
      t.check(!(await p.has('.game-item.open')), 'второе нажатие закрывает игру', p);
      // «▶ Играть» in the opened panel still plays
      await p.tap('.game-item[data-game=laser] .gi-rec');
      await p.waitFor('.game-item.open[data-game=laser] .gp-play');
      await t.sleep(350);
      await p.tap('.game-item.open[data-game=laser] .gp-play');
      await p.waitFor('.game-overlay');
      await p.tap('.game-close');
      await p.waitFor('.game-overlay', { gone: true, timeout: 3e3 }).catch(() => t.check(false, '✕ не закрыл игру', p));
    });

    await t.step('турнир: лиги групп и пар', async () => {
      await p.tap('[data-a=tab][data-v=pet]');
      await p.tap('[data-a=tab][data-v=games]');
      await p.waitFor('.league-tabs');
      await p.tap('.league-tab[data-v=pairs]');
      await t.sleep(300);
      t.check(await p.has('.league-tab.on[data-v=pairs]'), 'переключатель «💞 Пары» включился', p);
      await p.audit('топ пар', { gender: 'f' });
      await p.tap('.league-tab[data-v=groups]');
      await t.sleep(300);
      t.check(await p.has('.lb-cats li.me'), 'в топе групп своя кошка отмечена', p);
      await p.audit('топ групп', { gender: 'f' });
    });

    // «🎮 Мини-игры» under the rings on «Кошка» (idea 16, 31.12): a tile starts its game at once, the dots count the games
    // with a reward left. Боря has all six: Аня's games above are spent
    await t.step('«Кошка»: плитка «🎮 Мини-игры» сразу запускает игру', async () => {
      const q = await t.player({ uid: 602, name: 'Боря', chat, width: 320 });
      q.patch.set('/games.js', seam);
      await q.open();
      await q.waitFor('#catGames .cg-tile');
      const tiles = await q.ev(() => [...document.querySelectorAll('#catGames .cg-tile')].map((b) => b.dataset.v));
      t.check(tiles.join() === Object.keys(PLAY_GAMES).join(), `на «Кошке» плитка на каждую игру: ${tiles.join()}`, q);
      const head = await q.text('#catGames');
      t.check(/1 очко = 1 мурр/.test(head) && /с наградой ещё 6 из 6/.test(head), `в блоке правило и игры с наградой: ${head}`, q);
      await q.audit('«Кошка»: блок мини-игр', { gender: st.pet.gender });
      await q.tap('#catGames .cg-tile[data-v=laser]');
      await q.waitFor('.game-overlay');
      await t.sleep((GAMES.laser.minSec + 0.3) * 1000);
      await q.ev((s) => window.__qaFinish(s), 400);
      await q.waitFor('#sheet:not(.hidden) .result-big', { timeout: 8e3 });
      const text = await q.sheetText();
      t.check(/\+400 мурр/.test(text), `игра с «Кошки»: на листе «+400 мурр»: ${text.slice(0, 200)}`, q);
      await q.closeSheet();
      await q.waitFor('#catGames', { text: 'с наградой ещё 5 из 6', timeout: 4e3 }).catch(() => t.check(false, 'после игры с «Кошки» на одну точку меньше', q));
      t.check(!(await q.has('.game-item')), 'после игры остаёмся на «Кошке»', q);
      // «Игры» of Боря: Аня alone played the other five, so his points there go to the chat whole; the one he played is not so.
      // The chat is the only group and leads: no button in the tournament card
      await q.tap('[data-a=tab][data-v=games]');
      await q.waitFor('.my-games .game-item');
      const marked = await q.ev(() => [...document.querySelectorAll('.game-item')].filter((e) => e.querySelector('.gi-free')).map((e) => e.dataset.game).join());
      t.check(marked === Object.keys(PLAY_GAMES).filter((k) => k !== 'laser').join(), `«всё в зачёт» у игр, где Боря ещё не играл: ${marked}`, q);
      t.check(!(await q.has('.tour-go')), 'у лидера нет кнопки в карточке турнира', q);
      await q.audit('«Игры»: метки «всё в зачёт»', { gender: st.pet.gender });
    });

    await t.step('котёнок в коробке играет «пока ждём»', async () => {
      const chat2 = t.chat();
      const api = t.api(611, 'Вика');
      await api(`/api/state?chat=${chat2}`);
      await api('/api/create', { chat: chat2, random: true, gender: 'm' });
      const q = await t.player({ uid: 611, name: 'Вика', chat: chat2 });
      q.patch.set('/games.js', seam);
      await q.open();
      await q.tap('.wait-play');
      await q.waitFor('.game-overlay');
      await t.sleep((GAMES.catch.minSec + 0.3) * 1000);
      await q.ev(() => window.__qaFinish(250));
      await q.waitFor('#sheet:not(.hidden) .result-big', { timeout: 8e3 });
      const text = await q.sheetText();
      // the owner, 31.12: a game in the box counts like any, the coins wait in the kitten's piggy bank
      t.check(/мурр/.test(text) && /копятся в копилке котёнка/.test(text) && /с наградой ещё/.test(text), `котёнок в коробке: на листе награда и «копятся в копилке котёнка»: ${text.slice(0, 200)}`, q);
      await q.audit('результат котёнка в коробке', { gender: 'm' });
    });
  },
};
