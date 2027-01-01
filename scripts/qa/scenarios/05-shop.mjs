// The shop and the fitting room: coins and DEV Stars purchases, not enough coins, put on / take off, the fitting room's
// sections («✨ Наборы»: the New Year and the jewels of the atelier), trying on, buying there, a costume covering other places.
import { adopt, coins, sql } from '../lib/seed.mjs';

/** The fitting room's shadow root: its section buttons and its things. */
const ROOM = '[data-wd-preview]';

export default {
  title: 'Магазин и примерочная: монеты, звёзды (DEV), «не хватает», надеть/снять, разделы ателье, примерить, купить',
  async run(t) {
    for (const [gender, width, uid] of [['m', 393, 501], ['f', 320, 511]]) {
      const chat = t.chat();
      const label = gender === 'm' ? 'кот' : 'кошка';
      await adopt(t, chat, { a: [uid, 'Аня'], b: [uid + 1, 'Боря'], gender, name: gender === 'm' ? 'Барсик' : 'Мурка', days: 12 });
      await coins(t, chat, uid, 200);
      const p = await t.player({ uid, name: 'Аня', chat, width });
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });

      await t.step(`${label}: покупки за монеты`, async () => {
        await p.tap('[data-a=tab][data-v=shop]');
        await p.waitFor('.shop-tabs');
        await p.audit(`${label}: магазин, наряды`, { gender });
        await p.tap('[data-a=shopTab][data-v=food]');
        await p.tap('[data-a=buy][data-v=pouch]');
        const got = await p.waitToast(/Куплено/);
        t.check(/Пауч/.test(got), `тост покупки: «${got}»`, p);
        t.check((await p.text('.coins')).includes('185'), `монеты после пауча: ${await p.text('.coins')}`, p);
        await p.tap('[data-a=shopTab][data-v=wear]');
        await p.tap('[data-a=buy][data-v=bow]');
        await p.waitToast(/Куплено/);
        await p.waitFor('[data-a=equip][data-v="bow|0"]');
        await p.tap('[data-a=equip][data-v="bow|0"]');
        await p.waitFor('[data-a=equip][data-v="bow|1"]');
        let st = await t.api(uid, 'Аня')(`/api/state?chat=${chat}`);
        t.check(!st.pet.equipped.head, '«Снять» сняло бантик', p);
        await p.tap('[data-a=equip][data-v="bow|1"]');
        await p.waitFor('[data-a=equip][data-v="bow|0"]');
        st = await t.api(uid, 'Аня')(`/api/state?chat=${chat}`);
        t.check(st.pet.equipped.head === 'bow', '«Надеть» надело бантик', p);
        await p.audit(`${label}: бантик надет`, { gender });
      });

      await t.step(`${label}: не хватает монет`, async () => {
        await coins(t, chat, uid, 5);
        await p.open();
        await p.tap('[data-a=tab][data-v=shop]');
        await p.tap('[data-a=shopTab][data-v=home]');
        await p.waitFor('[data-a=needCoins]');
        await p.tap('[data-a=needCoins]');
        const tt = await p.waitToast(/Не хватает/);
        t.check(/\d+ 🪙/.test(tt), `тост «не хватает»: «${tt}»`, p);
        await p.audit(`${label}: не хватает`, { gender });
      });

      await t.step(`${label}: звёзды в DEV`, async () => {
        await p.tap('[data-a=shopTab][data-v=food]');
        await p.tap('[data-a=buyStars][data-v=pate]');
        const tt = await p.waitToast(/Спасибо/);
        t.genderText(`${label}: тост звёзд`, tt, gender);
        t.check(gender === 'm' ? /у кота/.test(tt) : /у кошки/.test(tt), `тост за звёзды в роде: «${tt}»`, p);
        const log = (await t.api(uid, 'Аня')(`/api/dev/log?chat=${chat}`)).log.map((l) => l.text);
        t.check(log.some((l) => /Подарок от щедрого|Паштет/.test(l)), `покупка за звёзды объявлена в чате: ${log[0]}`, p);
      });

      await t.step(`${label}: примерочная`, async () => {
        await coins(t, chat, uid, 3000);
        await p.open();
        await p.tap('[data-a=tab][data-v=shop]');
        await p.tap('[data-a=previewWardrobe]');
        await p.waitFor(() => !!document.querySelector('[data-wd-preview]')?.shadowRoot?.querySelector('.tabs button'), { timeout: 8e3 });
        await t.sleep(600);
        await p.audit(`${label}: примерочная`, { gender });
        const tabs = await p.ev(() => [...document.querySelector('[data-wd-preview]').shadowRoot.querySelectorAll('.tabs button')].map((b) => b.textContent.trim()));
        t.note(`${label}: разделы примерочной: ${tabs.join(' · ')}`);
        t.check(/Наборы/.test(tabs.find((x) => !/Моё/.test(x)) || ''), `примерочная открывается на «✨ Наборы»: ${tabs.join(' · ')}`, p);
        const groups = await p.ev(() => [...document.querySelector('[data-wd-preview]').shadowRoot.querySelectorAll('.grid > .sub')].map((b) => b.textContent.trim()));
        t.check(/Новый год/.test(groups[0] || '') && /Драгоценн/.test(groups[1] || ''), `в «Наборах» «Новый год», ниже «Драгоценная коллекция»: ${groups.join(' · ')}`, p);
        for (const name of tabs.slice(0, 12).map((x) => x.replace(/^[^А-Яа-яЁё]+/, '').replace(/скоро$/, ''))) {
          await p.tap('.tabs button', name, { within: ROOM });
          await t.sleep(250);
          const items = await p.ev(() => document.querySelector('[data-wd-preview]').shadowRoot.querySelectorAll('.grid > button').length);
          if (!items) t.check(false, `${label}: раздел «${name}» пустой`, p);
        }
        await p.audit(`${label}: примерочная, разделы пройдены`, { gender });
        // the New Year: try the first set on, then buy it
        await p.tap('.tabs button', 'Наборы', { within: ROOM });
        await t.sleep(300);
        const first = await p.ev(() => { const b = document.querySelector('[data-wd-preview]').shadowRoot.querySelector('.grid > button'); return b && (b.dataset.id || b.dataset.model); });
        await p.tap('.grid > button', null, { within: ROOM });
        await t.sleep(400);
        await p.audit(`${label}: примерили «${first}»`, { gender });
        const deal = await p.ev(() => document.querySelector('[data-wd-preview]').shadowRoot.querySelector('.deal')?.innerText || '');
        t.note(`${label}: панель вещи: ${deal.replace(/\s+/g, ' ').slice(0, 140)}`);
        const buy = await p.find('.deal .buy', null, { within: ROOM });
        if (buy.found && !buy.disabled) {
          const before = (await t.api(uid, 'Аня')(`/api/state?chat=${chat}`)).pet;
          await p.tap('.deal .buy', null, { within: ROOM });
          await t.sleep(1500);
          const after = (await t.api(uid, 'Аня')(`/api/state?chat=${chat}`)).pet;
          t.check(after.items.length > before.items.length, `${label}: «Купить» в примерочной ничего не купил (монет ${before.coins} → ${after.coins})`, p);
          await p.audit(`${label}: купили в примерочной`, { gender });
        } else t.note(`${label}: у «${first}» нет «Купить» (подарок)`);
        // a thing that is sold: the first one of «Шапки» that has «Купить» (coins or DEV Stars)
        await p.tap('.tabs button', 'Шапки', { within: ROOM });
        await t.sleep(300);
        let bought = false;
        for (let i = 0; i < 8 && !bought; i++) {
          await p.tap('.grid > button', null, { within: ROOM, nth: i });
          await t.sleep(300);
          const b = await p.find('.deal .buy', null, { within: ROOM });
          if (!b.found || b.disabled) continue;
          const before = (await t.api(uid, 'Аня')(`/api/state?chat=${chat}`)).pet;
          await p.tap('.deal .buy', null, { within: ROOM });
          await t.sleep(1500);
          const after = (await t.api(uid, 'Аня')(`/api/state?chat=${chat}`)).pet;
          bought = after.items.length > before.items.length;
          t.check(bought, `${label}: «Купить» в примерочной не купил вещь №${i + 1} (монет ${before.coins} → ${after.coins})`, p);
          await p.audit(`${label}: купили шапку в примерочной`, { gender });
          const head = Object.values(after.equipped);
          t.note(`${label}: после покупки на кошке: ${head.join(', ')}`);
        }
        if (!bought) t.note(`${label}: в «Шапках» не нашлось вещи с «Купить»`);
        await p.tap('.top .close', null, { within: ROOM });
        await p.sheetClosed();
        await p.audit(`${label}: после примерочной`, { gender });
      });

      await t.step(`${label}: игрушки`, async () => {
        await coins(t, chat, uid, 200);
        await p.open();
        await p.tap('[data-a=tab][data-v=shop]');
        await p.tap('[data-a=shopTab][data-v=toy]');
        await p.tap('[data-a=buy][data-v=mouse]');
        await p.waitToast(/Куплено/);
        await p.tap('[data-a=tab][data-v=pet]');
        sql(t.server, 'UPDATE pets SET energy = 90, sleep_until = 0 WHERE chat_id = ?', chat);
        await p.tap('[data-a=act][data-v=play]');
        await p.waitFor('#sheet .food[data-it=mouse]');
        await p.audit(`${label}: выбор игрушки`, { gender });
        await p.tap('#sheet .food[data-it=mouse]');
        await p.sheetClosed();
        await t.sleep(400);
        const st = await t.api(uid, 'Аня')(`/api/state?chat=${chat}`);
        t.check(st.pet.toys.mouse === 19, `мышка: осталось ${st.pet.toys.mouse} игр из 20`, p);
      });
    }
  },
};
