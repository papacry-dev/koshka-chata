// The cat's card (the name plate over the room): «🧬 Характер», renaming (who may, once a day); the gallery;
// «Твои котики»: switching homes, a group whose bot is gone gets «🗑 Удалить».
import { adopt } from '../lib/seed.mjs';

export default {
  title: 'Карточка кошки, «Характер», переименование, галерея, «Твои котики», переход между домами, «🗑 Удалить»',
  async run(t) {
    const chat1 = t.chat(), chat2 = t.chat(), chat3 = t.chat();
    await adopt(t, chat1, { a: [901, 'Аня'], b: [902, 'Боря'], gender: 'm', name: 'Барсик', days: 8 });
    await adopt(t, chat2, { a: [901, 'Аня'], b: [903, 'Вика'], gender: 'f', name: 'Мурка' });
    await t.api(901, 'Аня')(`/api/state?chat=${chat3}`);
    await t.api(901, 'Аня')('/api/create', { chat: chat3, random: true, gender: 'f', name: 'Ириска' }); // a kitten still in the box
    const p = await t.player({ uid: 901, name: 'Аня', chat: chat1, width: 320 });
    await p.open();
    await p.waitFor('.live-room.ready', { timeout: 10e3 });

    await t.step('карточка кота и «Характер»', async () => {
      await p.tap('.room-identity');
      await p.waitFor('#sheet:not(.hidden) .cc');
      await p.audit('карточка кота', { gender: 'm' });
      const char = await p.find('#sheet button', 'Характер');
      if (char.found) {
        await p.tap('#sheet button', 'Характер');
        await t.sleep(400);
        await p.audit('карточка: характер', { gender: 'm' });
      } else t.note('в карточке нет кнопки «Характер» (раздел открыт сразу?)');
      const text = await p.sheetText();
      t.check(/Характер/.test(text), 'в карточке есть «Характер»', p);
    });

    await t.step('переименовать: раз в сутки', async () => {
      await p.tap('#sheet [data-x=rename]');
      await p.waitFor('#newName');
      await p.audit('переименование', { gender: 'm' });
      await p.type('#newName', 'Огонёк');
      await p.tap('#sheet [data-x=ok]');
      const tt = await p.waitToast(/зовут/);
      t.check(/его зовут Огонёк/.test(tt), `тост переименования кота: «${tt}»`, p);
      await p.tap('.room-identity');
      await p.waitFor('#sheet:not(.hidden) .cc');
      const again = await p.find('#sheet [data-x=rename]');
      t.check(again.disabled, 'второй раз за сутки «Переименовать» неактивна', p);
      t.note(`после переименования: ${(await p.text('#sheet .cc-note')).slice(0, 120)}`);
      await p.closeSheet();
      const feed = await p.text('.feed');
      t.check(/переименовал\(а\): Барсик → Огонёк/.test(feed), `в ленте: ${feed.slice(0, 120)}`, p);
    });

    await t.step('не админ группы не переименует', async () => {
      const q = await t.player({ uid: 902, name: 'Боря', chat: chat1 });
      await t.api(902, 'Боря')('/api/dev/admin', { chat: chat1, admin: false });
      await q.open();
      await q.waitFor('.live-room.ready', { timeout: 10e3 });
      t.check(!(await q.has('.freq-chip')), 'не-админ не видит 🔔', q);
      await q.tap('.room-identity');
      await q.waitFor('#sheet:not(.hidden) .cc');
      const r = await q.find('#sheet [data-x=rename]');
      t.check(r.disabled, 'у не-админа «Переименовать» неактивна', q);
      await q.audit('карточка у не-админа', { gender: 'm' });
      const st = await t.api(902, 'Боря')('/api/pet/rename', { chat: chat1, name: 'Хакер' }).then(() => 'принято', (e) => e.message);
      t.check(st !== 'принято', `сервер не дал не-админу переименовать: ${st}`, q);
      await q.close();
    });

    await t.step('галерея', async () => {
      await p.tap('[data-a=gallery]');
      await p.waitFor('.museum', { timeout: 8e3 });
      await t.sleep(1500);
      await p.audit('галерея', { gender: 'm', allowOverflow: true });
      await p.shot('gallery');
      const back = await p.find('.museum button, .museum [role=button]', 'Назад');
      if (back.found) { await p.tap('.museum button, .museum [role=button]', 'Назад'); await p.waitFor('.museum', { gone: true, timeout: 4e3 }).catch(() => t.check(false, '«Назад» не закрыл галерею', p)); }
      else { t.note('в галерее не нашлась кнопка «Назад»'); await p.open(); }
    });

    await t.step('«Твои котики»: дома и переход', async () => {
      await p.tap('.chat-back');
      await p.waitFor('.homes-head');
      await p.audit('твои котики');
      const rows = await p.ev(() => [...document.querySelectorAll('.home-row')].map((r) => r.innerText.replace(/\s+/g, ' ')));
      t.check(rows.length === 3, `в списке 3 дома: ${rows.join(' | ')}`, p);
      t.check(rows.some((r) => /Ириска в коробке/.test(r)), `котёнок в коробке подписан: ${rows.join(' | ')}`, p);
      await p.tap(`.home-row[data-v="${chat2}"]`);
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      t.check((await p.text('.pet-name')).includes('Мурка'), 'открылся дом Мурки', p);
      await p.audit('дом Мурки', { gender: 'f' });
      await p.tap('.chat-back');
      await p.tap(`.home-row[data-v="${chat3}"]`);
      await p.waitFor('.warm-slots');
      await p.audit('дом с котёнком в коробке', { gender: 'f' });
    });

    await t.step('бота убрали из группы: «🗑 Удалить»', async () => {
      await t.api(901, 'Аня')('/api/dev/bot', { chat: chat2, active: false });
      await p.tap('.chat-back');
      await p.waitFor('.homes-head');
      await t.sleep(600);
      t.check(await p.has('.home.gone'), 'дом без бота серый', p);
      await p.audit('список с домом без бота');
      t.allow(/Ты не участник этого чата/);
      await p.tap(`.home-row[data-v="${chat2}"]`);
      const tt = await p.waitToast(/./, 4e3).catch(() => null);
      t.note(`нажали на дом без бота: «${tt}»`);
      t.allow();
      await p.tap(`[data-a=forgetHome][data-v="${chat2}"]`);
      await p.waitFor('#sheet:not(.hidden) [data-x=ok]');
      await p.audit('удалить из списка?', { gender: 'f' });
      await p.tap('#sheet [data-x=ok]');
      await p.waitToast(/Убрали/);
      t.check(!(await p.has(`.home-row[data-v="${chat2}"]`)), 'дом пропал из списка', p);
      await t.api(901, 'Аня')('/api/dev/bot', { chat: chat2, active: true });
      const me = await t.api(901, 'Аня')('/api/me');
      t.check(!me.chats.some((c) => c.chat_id === chat2), 'вернули бота — дом в списке только после захода', p);
    });
  },
};
