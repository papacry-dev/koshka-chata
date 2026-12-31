// The night of 31.12 → 1.01 (game time, TZ_OFFSET): December's show is summed up as one list, January's starts in two
// leagues (FAIR_LEAGUES_FROM), the tournament week goes on. The server's clock is moved (scripts/qa/lib/preload.mjs) and
// the browser's too; the minute tick does the rest. Last in the run: the clock stays moved.
import { adopt, sql } from '../lib/seed.mjs';
import { pairHome } from './08-fair.mjs';
import { WEEK_PRIZES, WEEK_PRIZE_REST } from '../../../public/shared.js';

const TZ = Number(process.env.TZ_OFFSET || 5);
/** The moment of local time `iso` (e.g. '2027-01-01T00:10') as a shift from now. */
const shiftTo = (iso) => Date.parse(`${iso}:00Z`) - TZ * 3600e3 - Date.now();

export default {
  title: 'Новый год: итоги выставки декабря, январь в двух лигах, итоги недели 4 января в двух лигах',
  async run(t) {
    const groups = [], pairs = [];
    for (let i = 0; i < 3; i++) {
      const chat = t.chat();
      await adopt(t, chat, { a: [9900 + i * 2, 'Аня'], b: [9901 + i * 2, 'Боря'], gender: i ? 'f' : 'm', name: ['Барсик', 'Мурка', 'Ириска'][i] });
      await t.api(9900 + i * 2, 'Аня')('/api/fair/register', { chat });
      groups.push([chat, 9900 + i * 2, i ? 'f' : 'm']);
    }
    for (let i = 0; i < 2; i++) {
      const chat = await pairHome(t, 9950 + i * 2, 9951 + i * 2, i ? 'f' : 'm');
      await t.api(9950 + i * 2, 'Аня')('/api/fair/register', { chat });
      pairs.push([chat, 9950 + i * 2, i ? 'f' : 'm']);
    }
    // the tournament week (28.12–3.01): «Прыжок на шкаф» has no least time, so a short game counts
    const playPower = async (uid, chat, score) => {
      const api = t.api(uid, 'Аня');
      const { sid } = await api('/api/game/start', { chat, game: 'power' });
      await t.sleep(2600);
      return api('/api/game/finish', { sid, score });
    };
    for (const [i, [chat, uid]] of [...groups, ...pairs].entries()) await playPower(uid, chat, 100 + i * 30);
    const dec = await t.api(groups[0][1], 'Аня')(`/api/fair?chat=${groups[0][0]}`);
    t.note(`декабрь: месяц ${dec.month}, участников ${dec.participants}, split=${!!dec.split}`);

    let shift;
    await t.step('часы сервера: 1 января 00:10', async () => {
      shift = shiftTo('2027-01-01T00:10');
      if (shift < 0) { t.note('уже 2027 год: сдвиг не нужен'); shift = 0; }
      await t.server.restart({ shift });
      // the minute tick sums up the month; it runs a minute after the start
      const until = Date.now() + 75e3;
      let fair;
      while (Date.now() < until) {
        await t.sleep(3000);
        fair = await t.api(groups[0][1], 'Аня')(`/api/fair?chat=${groups[0][0]}`);
        if (fair.prevMonth === '2026-12' && fair.podium?.length) break;
      }
      t.check(fair.month === '2027-01', `месяц выставки после полуночи: ${fair.month}`);
      t.check(fair.split, 'январь в двух лигах (split)');
      t.check(fair.podium?.length, `победители декабря есть: ${JSON.stringify(fair.podium?.map((r) => r.pet_name))}`);
      t.check(fair.myLast, `место в декабре у своей кошки: ${JSON.stringify(fair.myLast)}`);
      const names = fair.podium.map((r) => r.pet_name);
      t.check(names.some((n) => /Барсик|Мурка|Ириска/.test(n)) && fair.podium.length >= 3, `декабрь одним списком (группы и пары вместе): ${names.join(', ')}`);
    });

    for (const [chat, uid, gender] of [groups[0], pairs[0], groups[1]]) {
      await t.step(`экран выставки 1 января: ${chat === pairs[0][0] ? 'пара' : 'группа'} (${gender})`, async () => {
        const p = await t.player({ uid, name: 'Аня', chat, width: 320, clockShift: shift });
        await p.open();
        await p.waitFor('.live-room.ready', { timeout: 10e3 });
        await p.audit('комната 1 января', { gender });
        await p.tap('[data-a=tab][data-v=fair]');
        await p.waitFor('.hero.fair');
        await t.sleep(800);
        const head = await p.text('.hero.fair h2');
        t.check(/января/.test(head), `заголовок: «${head}»`, p);
        t.check(await p.has('[data-a=fairRegister]'), 'в январе снова «🏆 Участвовать»', p);
        t.check(await p.has('.league-tabs'), 'над «Кто милее?» переключатель лиг', p);
        const podium = await p.ev(() => [...document.querySelectorAll('.card')].find((c) => /Победители/.test(c.innerText))?.innerText || '');
        t.check(/декабря/.test(podium), `«Победители декабря» на экране: ${podium.replace(/\s+/g, ' ').slice(0, 120)}`, p);
        await p.audit('выставка 1 января', { gender });
        await p.tap('[data-a=fairRegister]');
        await p.waitToast(/Записаны/);
        await t.sleep(600);
        await p.audit('записались в январе', { gender });
        const status = await p.text('.hero.fair .fair-now');
        t.note(`${chat === pairs[0][0] ? 'пара' : 'группа'}: «${status.replace(/\s+/g, ' ')}»`);
        if (chat === pairs[0][0]) t.check(/пар/.test(status), `пара считает места среди пар: «${status}»`, p);
        await p.tap('[data-a=tab][data-v=games]');
        await p.waitFor('.my-games');
        await p.audit('турнир 1 января', { gender });
        await p.tap('[data-a=tab][data-v=pet]');
        const card = await p.find('.room-identity');
        if (card.found) {
          await p.tap('.room-identity');
          await p.waitFor('#sheet:not(.hidden) .cc');
          await p.audit('карточка 1 января', { gender });
          await p.closeSheet();
        }
      });
    }

    // before the next restart: the DEV log of what the bot would write lives in the server's memory
    await t.step('сообщения бота об итогах декабря', async () => {
      // a pair's posts go to each of the two privately (DEV keeps them under the people, not the pair): groups only
      for (const [chat, uid, gender] of groups) {
        const log = (await t.api(uid, 'Аня')(`/api/dev/log?chat=${chat}`)).log.map((l) => l.text);
        const res = log.filter((l) => /выставк/i.test(l));
        t.check(res.length, `в дом ${chat} пришли итоги выставки`);
        for (const l of res) t.genderText(`итоги выставки (${gender})`, l, gender);
        if (pairs.some(([c]) => c === chat)) for (const l of res) t.check(!/ чат/.test(l), `паре итоги без «чат»: ${l.slice(0, 120)}`);
      }
    });
    await t.step('понедельник 4 января: итоги недели в двух лигах', async () => {
      const before = await t.api(groups[2][1], 'Аня')(`/api/state?chat=${groups[2][0]}`);
      const pairBefore = await t.api(pairs[1][1], 'Аня')(`/api/state?chat=${pairs[1][0]}`);
      // other scenarios of the run played this week too: the prize follows the place the week ends with
      const rankG = (await t.api(groups[2][1], 'Аня')(`/api/tournament?chat=${groups[2][0]}`)).mine?.rank;
      const rankP = (await t.api(pairs[1][1], 'Аня')(`/api/tournament?chat=${pairs[1][0]}`)).mine?.rank;
      const prize = (rank) => WEEK_PRIZES[rank - 1] || WEEK_PRIZE_REST;
      t.note(`перед понедельником: группа ${rankG}-я, пара ${rankP}-я`);
      shift = shiftTo('2027-01-04T00:10');
      if (shift < 0) { t.note('уже после 4 января: шаг пропущен'); return; }
      // three days without care: a cat would leave for the neighbour (by design); these were cared for till the night
      await t.server.stop();
      const ids = [...groups, ...pairs].map(([c]) => c);
      sql(t.server, `UPDATE pets SET updated_at = ?, hunger = 100, health = 100, mood = 90, clean = 100, energy = 100 WHERE status = 'alive' AND chat_id IN (${ids.map(() => '?').join(',')})`, Date.now() + shift, ...ids);
      await t.server.start({ shift });
      const until = Date.now() + 75e3;
      let tour;
      while (Date.now() < until) {
        await t.sleep(3000);
        tour = await t.api(groups[2][1], 'Аня')(`/api/tournament?chat=${groups[2][0]}`);
        if (tour.lastWeek) break;
      }
      t.check(tour?.lastWeek, `у группы «прошлая неделя»: ${JSON.stringify(tour?.lastWeek)}`);
      const after = await t.api(groups[2][1], 'Аня')(`/api/state?chat=${groups[2][0]}`);
      t.check(after.pet.coins - before.pet.coins >= prize(rankG), `приз недели группе (${rankG}-е место): монет ${before.pet.coins} → ${after.pet.coins}, ждали +${prize(rankG)}`);
      if (rankG <= 3) t.check(after.pet.medals.some((m) => /недели/.test(m.label)), `медаль недели у группы с ${rankG}-м местом: ${JSON.stringify(after.pet.medals.map((m) => m.label))}`);
      const pairAfter = await t.api(pairs[1][1], 'Аня')(`/api/state?chat=${pairs[1][0]}`);
      t.check(pairAfter.pet.coins - pairBefore.pet.coins >= prize(rankP), `паре монеты за ${rankP}-е место в лиге пар: ${pairBefore.pet.coins} → ${pairAfter.pet.coins}, ждали +${prize(rankP)}`);
      t.check(!pairAfter.pet.medals.some((m) => /недели/.test(m.label)), `медали лиги пар только от 5 пар: ${JSON.stringify(pairAfter.pet.medals.map((m) => m.label))}`);
      const ptour = await t.api(pairs[1][1], 'Аня')(`/api/tournament?chat=${pairs[1][0]}`);
      t.check(ptour.lastWeek, `у пары «прошлая неделя»: ${JSON.stringify(ptour.lastWeek)}`);
      for (const [chat, uid, gender] of [groups[2], pairs[1]]) {
        const p = await t.player({ uid, name: 'Аня', chat, width: 320, clockShift: shift });
        await p.open();
        await p.waitFor('.live-room.ready', { timeout: 10e3 });
        await p.tap('[data-a=tab][data-v=games]');
        await p.waitFor('.my-games');
        await t.sleep(500);
        const text = await p.ev(() => document.body.innerText);
        t.check(/Прошлая неделя/.test(text), `на вкладке игр «Прошлая неделя»: ${chat}`, p);
        await p.audit('турнир после итогов недели', { gender });
        await p.tap('[data-a=tab][data-v=pet]');
        await p.waitFor('.live-room');
        await p.audit('комната после итогов недели', { gender });
      }
    });

  },
};
