// The same game as inside Telegram: a stub of Telegram.WebApp (initData empty, so DEV still signs the requests) takes the
// app down its Telegram paths: haptics, the header colour, BackButton in the gallery, shareMessage for the box and the
// brag card, openInvoice for Stars. Nothing must throw.
import { adopt } from '../lib/seed.mjs';

export default {
  title: 'Как в Telegram: заглушка WebApp — вибро, BackButton в галерее, shareMessage, openInvoice',
  async run(t) {
    const chat = t.chat(), box = t.chat();
    await adopt(t, chat, { a: [1401, 'Аня'], b: [1402, 'Боря'], gender: 'm', name: 'Барсик' });
    const p = await t.player({ uid: 1401, name: 'Аня', chat, width: 393, telegram: true });

    await t.step('вход и уход', async () => {
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      const calls = (await p.tgCalls()).map((c) => c.name);
      t.check(calls.includes('ready') && calls.includes('expand'), `WebApp.ready/expand: ${[...new Set(calls)].join(', ')}`, p);
      await p.tap('[data-a=act][data-v=pet]');
      await t.sleep(500);
      await p.audit('комната в Telegram', { gender: 'm' });
    });

    await t.step('галерея и BackButton', async () => {
      await p.tgCalls();
      await p.tap('[data-a=gallery]');
      await p.waitFor('.museum', { timeout: 8e3 });
      await t.sleep(800);
      const calls = (await p.tgCalls()).map((c) => c.name);
      t.check(calls.includes('BackButton.show') && calls.includes('BackButton.onClick'), `в галерее Telegram-кнопка «Назад»: ${calls.join(', ')}`, p);
      await p.open();
    });

    await t.step('звёзды через openInvoice (отмена)', async () => {
      await p.tap('[data-a=tab][data-v=shop]');
      await p.tap('[data-a=shopTab][data-v=food]');
      await p.tgCalls();
      await p.tap('[data-a=buyStars][data-v=pate]');
      await t.sleep(800);
      const toasts = await p.toasts();
      t.note(`звёзды в DEV с заглушкой Telegram: ${toasts.join(' | ') || 'без тоста'}`);
    });

    await t.step('коробка: «Позвать чат приласкать» через shareMessage', async () => {
      const api = t.api(1403, 'Вика');
      await api(`/api/state?chat=${box}`);
      await api('/api/create', { chat: box, random: true, gender: 'f' });
      const q = await t.player({ uid: 1403, name: 'Вика', chat: box, width: 320, telegram: true });
      await q.open();
      await q.waitFor('[data-a=shareEgg]');
      await q.tap('[data-a=shareEgg]');
      const tt = await q.waitToast(/./, 8e3).catch(() => null);
      t.check(tt, '«Позвать чат приласкать» ничего не ответил', q);
      t.note(`коробка в Telegram без бота: «${tt}»`);
      await q.audit('коробка в Telegram', { gender: 'f' });
    });
  },
};
