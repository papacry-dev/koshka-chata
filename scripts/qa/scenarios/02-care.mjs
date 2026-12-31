// Care for an adopted cat (a кошка at 320 px, a кот at 393 px): feed, play, pet, litter, heal; the day's limits;
// the sleeping cat.
import { adopt, sql } from '../lib/seed.mjs';

async function careRound(t, p, gender) {
  const label = gender === 'm' ? 'кот' : 'кошка';
  // a full cat refuses plain food, a tired one will not play, a clean tray needs no cleaning: the needs go down first
  // (a cat may doze off after a meal: the screen is asked again when it shows her asleep)
  const need = async (set) => {
    sql(t.server, `UPDATE pets SET ${set}, sleep_until = 0 WHERE chat_id = ?`, p.chat);
    if (await p.has('.sleep-banner')) { await p.open(); await p.waitFor('.live-room.ready', { timeout: 10e3 }); }
  };
  await t.step(`${label}: кормить до лимита`, async () => {
    await need('hunger = 99');
    await p.tap('[data-a=act][data-v=feed]');
    await p.waitFor('#sheet:not(.hidden) .food');
    await p.tap('#sheet .food[data-it=kibble]');
    await p.sheetClosed();
    const full = await p.waitToast(/сыт/);
    t.check(gender === 'm' ? /сыт и/.test(full) : /сыта и/.test(full), `сытость в роде: «${full}»`, p);
    for (let i = 0; i < 5; i++) {
      await need('hunger = 20');
      await p.tap('[data-a=act][data-v=feed]');
      await p.waitFor('#sheet:not(.hidden) .food');
      if (i === 0) await p.audit(`${label}: что съест`, { gender });
      await p.tap('#sheet .food[data-it=kibble]');
      await p.sheetClosed();
      await t.sleep(250);
    }
    const dots = await p.ev(() => document.querySelectorAll('[data-v=feed] .dots i.on').length);
    t.check(dots === 0, `после 5 кормлений точек не осталось, а их ${dots}`, p);
    t.check(await p.has('.act.off[data-v=feed]'), 'кнопка «Кормить» погасла после лимита', p);
    await p.toasts();
    await need('hunger = 20');
    await p.tap('[data-a=act][data-v=feed]', null, { allowDisabled: true });
    if (await p.has('#sheet:not(.hidden) .food')) { await p.tap('#sheet .food[data-it=kibble]'); }
    const tt = await p.waitToast(/лимит/);
    t.check(/другим из чата|половинке/.test(tt), `тост о лимите: «${tt}»`, p);
    await p.audit(`${label}: после лимита еды`, { gender });
  });

  await t.step(`${label}: играть, гладить, лоток`, async () => {
    await need('energy = 10');
    await p.tap('[data-a=act][data-v=play]');
    await p.waitFor('#sheet:not(.hidden) .food');
    await p.tap('#sheet .food[data-it=paper]');
    const tired = await p.waitToast(/устал/);
    t.check(gender === 'm' ? /устал и/.test(tired) : /устала и/.test(tired), `усталость в роде: «${tired}»`, p);
    for (let i = 0; i < 4; i++) {
      await need('energy = 90');
      await p.tap('[data-a=act][data-v=play]');
      await p.waitFor('#sheet:not(.hidden) .food');
      if (i === 0) await p.audit(`${label}: с чем поиграет`, { gender });
      await p.tap('#sheet .food[data-it=paper]');
      await p.sheetClosed();
      await t.sleep(200);
    }
    for (let i = 0; i < 8; i++) { await p.tap('[data-a=act][data-v=pet]'); await t.sleep(220); }
    await need('clean = 100');
    await p.tap('[data-a=act][data-v=litter]');
    await p.waitToast(/чистый/);
    for (let i = 0; i < 3; i++) { await need('clean = 20'); await p.tap('[data-a=act][data-v=litter]'); await t.sleep(250); }
    const left = await p.ev(() => [...document.querySelectorAll('.actions .act')].map((b) => b.dataset.v + ':' + b.querySelectorAll('.dots i.on').length).join(' '));
    t.check(/play:0/.test(left) && /pet:0/.test(left) && /litter:0/.test(left), `все лимиты исчерпаны: ${left}`, p);
    await p.audit(`${label}: после ухода`, { gender });
  });
}

export default {
  title: 'Уход: кормить, играть, гладить, лоток, лекарство, лимиты, сон (кошка 320 px и кот 393 px)',
  async run(t) {
    const chatF = t.chat(), chatM = t.chat();
    await adopt(t, chatF, { gender: 'f', name: 'Мурка' });
    await adopt(t, chatM, { a: [203, 'Аня'], b: [204, 'Боря'], gender: 'm', name: 'Барсик' });
    const f = await t.player({ uid: 201, name: 'Мурка', chat: chatF, width: 320 });
    const m = await t.player({ uid: 203, name: 'Аня', chat: chatM });
    await f.open();
    await f.waitFor('.live-room.ready', { timeout: 10e3 });
    await f.audit('комната кошки', { gender: 'f' });
    await careRound(t, f, 'f');
    await m.open();
    await m.waitFor('.live-room.ready', { timeout: 10e3 });
    await m.audit('комната кота', { gender: 'm' });
    await careRound(t, m, 'm');

    await t.step('болеет: лекарство одно в день', async () => {
      sql(t.server, 'UPDATE pets SET health = 30 WHERE chat_id = ?', chatM);
      await m.open();
      await m.waitFor('.heal-banner');
      const banner = await m.text('.heal-banner');
      t.check(/Кот болеет/.test(banner), `баннер болезни для кота: «${banner}»`, m);
      await m.audit('кот болеет', { gender: 'm' });
      await m.tap('.heal-banner [data-a=act][data-v=heal]');
      await t.sleep(500);
      t.check(await m.has('.heal-banner button[disabled]'), 'после лекарства кнопка 💊 неактивна до завтра', m);
      sql(t.server, 'UPDATE pets SET health = 50 WHERE chat_id = ?', chatF);
      await f.open();
      await f.waitFor('.heal-banner');
      const fb = await f.text('.heal-banner');
      t.check(/Кошке нездоровится/.test(fb), `баннер для кошки: «${fb}»`, f);
      await f.audit('кошке нездоровится', { gender: 'f' });
    });

    await t.step('спит: кормить нельзя, гладить можно', async () => {
      const chat = t.chat();
      await adopt(t, chat, { a: [205, 'Вика'], b: [206, 'Гоша'], gender: 'f', name: 'Соня' });
      sql(t.server, 'UPDATE pets SET sleep_until = ? WHERE chat_id = ?', Date.now() + 3600e3, chat);
      const p = await t.player({ uid: 205, name: 'Вика', chat, width: 320 });
      await p.open();
      await p.waitFor('.sleep-banner');
      const sb = await p.text('.sleep-banner');
      t.check(/Спящую не кормят/.test(sb), `баннер сна для кошки: «${sb}»`, p);
      await p.audit('спит', { gender: 'f' });
      await p.tap('[data-a=act][data-v=feed]');
      const tt = await p.waitToast(/спит/);
      t.check(tt.includes('Соня'), `тост «спит» с именем: «${tt}»`, p);
      t.check(!(await p.sheetOpen()), 'спящей не открывается выбор еды', p);
      await p.tap('[data-a=act][data-v=pet]');
      await t.sleep(600);
      await p.audit('погладили спящую', { gender: 'f' });
    });
  },
};
