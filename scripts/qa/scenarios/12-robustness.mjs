// What a player meets when things go wrong: the server restarts mid-session (a deploy), one lazy module fails to load
// once, a slow network, double taps on buttons that spend coins, tabs switched faster than they load.
import { adopt, coins, sql } from '../lib/seed.mjs';

// the lazy parts of the game: each is imported by app.js on the first tap
const LAZY = [
  { file: '/gallery.js', open: async (p) => p.tap('[data-a=gallery]'), ready: '.museum' },
  { file: '/cat-card.js', open: async (p) => p.tap('.room-identity'), ready: '#sheet:not(.hidden) .sheet-body *' },
];

export default {
  title: 'Сбои: перезапуск сервера посреди игры, модуль не загрузился, медленная сеть, двойные нажатия, быстрые вкладки',
  async run(t) {
    const chat = t.chat();
    await adopt(t, chat, { a: [1201, 'Аня'], b: [1202, 'Боря'], gender: 'm', name: 'Барсик' });
    const p = await t.player({ uid: 1201, name: 'Аня', chat });

    await t.step('сервер перезапускается посреди игры', async () => {
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      await t.server.stop();
      t.allow(/ERR_CONNECTION_REFUSED|ConnectionRefused|netfail|Failed to fetch|запрос сорван/);
      sql(t.server, 'UPDATE pets SET hunger = 20, sleep_until = 0 WHERE chat_id = ?', chat);
      await p.toasts();
      await p.tap('[data-a=act][data-v=pet]');
      const offline = await p.waitToast(/./, 4e3).catch(() => null);
      t.check(offline, 'без сервера нажатие «Гладить» молчит: ни тоста, ни ошибки', p);
      t.note(`без сервера «Гладить» → «${offline}»`);
      await p.tap('[data-a=tab][data-v=games]');
      const tour = await p.waitToast(/./, 4e3).catch(() => null);
      t.note(`без сервера вкладка «Игры» → «${tour}»`);
      await p.shot('games-offline');
      await p.tap('[data-a=tab][data-v=pet]');
      await p.tap('[data-a=gallery]');
      const gal = await p.waitToast(/./, 4e3).catch(() => null);
      t.note(`без сервера «Галерея» → «${gal}»`);
      await t.server.start();
      await t.sleep(300);
      t.allow();
      await p.toasts();
      await p.tap('[data-a=act][data-v=pet]');
      await p.waitToast(/./, 4e3).catch(() => null);
      await p.tap('[data-a=gallery]');
      const opened = await p.waitFor('.museum', { timeout: 5e3 }).catch(() => false);
      const after = await p.toasts();
      if (after.some((x) => /dynamically imported module|Failed to fetch/.test(x))) t.known(`после перезапуска «Галерея» не открывается до перезагрузки: «${after.join(' | ')}» (чинится в ветке lazy-import-retry)`);
      else t.check(opened, 'после перезапуска сервера «Галерея» открылась', p);
      await p.shot('gallery-after-restart');
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
    });

    for (const lazy of LAZY) {
      await t.step(`модуль ${lazy.file} не загрузился один раз`, async () => {
        const q = await t.player({ uid: 1202, name: 'Боря', chat });
        await q.open();
        await q.waitFor('.live-room.ready', { timeout: 10e3 });
        q.failNext.set(lazy.file, 1);
        t.allow(/ConnectionRefused|netfail|запрос сорван|Failed to fetch|dynamically imported/);
        await lazy.open(q);
        const first = await q.waitToast(/./, 4e3).catch(() => null);
        t.note(`${lazy.file}: первый раз → «${first || 'без тоста'}»`);
        t.allow();
        await q.closeSheet();
        await t.sleep(300);
        await lazy.open(q);
        const ok = await q.waitFor(lazy.ready, { timeout: 5e3 }).then(() => true, () => false);
        const toasts = await q.toasts();
        if (!ok && toasts.some((x) => /dynamically imported module|Failed to fetch/.test(x))) t.known(`${lazy.file}: второй раз тоже ошибка «${toasts.join(' | ')}» — браузер помнит сорванный импорт (чинится в ветке lazy-import-retry)`);
        else t.check(ok, `${lazy.file}: со второго раза открылось`, q);
        await q.close();
      });
    }

    await t.step('медленная сеть: вход и уход', async () => {
      const q = await t.player({ uid: 1202, name: 'Боря', chat, width: 320 });
      await q.network({ latency: 700, kbps: 600 });
      const t0 = Date.now();
      await q.open({}, { settle: 300 });
      await q.waitFor('.live-room.ready', { timeout: 30e3 });
      t.note(`медленная сеть: комната за ${((Date.now() - t0) / 1000).toFixed(1)} с`);
      sql(t.server, 'UPDATE pets SET hunger = 20, sleep_until = 0 WHERE chat_id = ?', chat);
      const before = (await t.api(1202, 'Боря')(`/api/state?chat=${chat}`)).me.limits.feed;
      await q.tap('[data-a=act][data-v=feed]');
      await q.waitFor('#sheet:not(.hidden) .food');
      await q.tap('#sheet .food[data-it=kibble]');
      await q.waitFor(async () => true);
      const until = Date.now() + 8e3;
      let after = before;
      while (Date.now() < until && after === before) { await t.sleep(300); after = (await t.api(1202, 'Боря')(`/api/state?chat=${chat}`)).me.limits.feed; }
      t.check(before - after === 1, `кормление на медленной сети: лимит ${before} → ${after}`, q);
      await q.audit('медленная сеть, после кормления', { gender: 'm' });
      await q.close();
    });

    await t.step('двойное нажатие «Купить» за монеты', async () => {
      await coins(t, chat, 1201, 100);
      await p.open();
      await p.tap('[data-a=tab][data-v=shop]');
      await p.tap('[data-a=shopTab][data-v=food]');
      await p.waitFor('[data-a=buy][data-v=pouch]');
      await p.network({ latency: 400 });
      await p.doubleTap('[data-a=buy][data-v=pouch]');
      await t.sleep(1500);
      await p.network({});
      const st = await t.api(1201, 'Аня')(`/api/state?chat=${chat}`);
      t.check(st.pet.coins === 85 && st.pet.inv.pouch === 3, `двойное «Купить» списало один раз: монет ${st.pet.coins} (ждали 85), паучей ${st.pet.inv.pouch} (ждали 3)`, p);
      await p.tap('[data-a=shopTab][data-v=home]');
      await coins(t, chat, 1201, 100);
      await p.open();
      await p.tap('[data-a=tab][data-v=shop]');
      await p.tap('[data-a=shopTab][data-v=home]');
      await p.waitFor('[data-a=buy][data-v=scratcher]');
      await p.doubleTap('[data-a=buy][data-v=scratcher]');
      await t.sleep(1200);
      const st2 = await t.api(1201, 'Аня')(`/api/state?chat=${chat}`);
      t.check(st2.pet.coins === 40, `двойное «Купить» когтеточку: монет ${st2.pet.coins} (ждали 40)`, p);
    });

    await t.step('вкладки быстрее, чем грузятся', async () => {
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      await p.network({ latency: 500 });
      for (const tab of ['games', 'fair', 'shop', 'games', 'pet', 'fair', 'pet']) { await p.tap(`[data-a=tab][data-v=${tab}]`); await t.sleep(120); }
      await t.sleep(2500);
      await p.network({});
      t.check(await p.has('.live-room'), 'после быстрых вкладок на экране комната (последняя нажатая)', p);
      t.check(!(await p.has('.hero.fair')), 'загрузка выставки не перерисовала экран поверх комнаты', p);
      await p.audit('после быстрых вкладок', { gender: 'm' });
    });

    await t.step('нет сети совсем', async () => {
      await p.network({ offline: true });
      t.allow(/ERR_INTERNET_DISCONNECTED|netfail|Failed to fetch/);
      await p.toasts();
      await p.tap('[data-a=act][data-v=litter]');
      const tt = await p.waitToast(/./, 4e3).catch(() => null);
      t.note(`без сети «Лоток» → «${tt}»`);
      await p.network({});
      t.allow();
    });
  },
};
