// The small things around: «💡 Идея», how often the cat writes (🔔, admins only), the sound, the whole feed, naming the
// house, carrying the cat to another group and back home.
import { adopt, sql } from '../lib/seed.mjs';

export default {
  title: '«Идея», 🔔 частота, звук, вся лента, название дома, переезд в другую группу',
  async run(t) {
    const chat = t.chat(), other = t.chat();
    await adopt(t, chat, { a: [1301, 'Аня'], b: [1302, 'Боря'], gender: 'f', name: 'Мурка' });
    await t.api(1301, 'Аня')(`/api/state?chat=${other}`); // a second group of hers, with nobody living there
    const p = await t.player({ uid: 1301, name: 'Аня', chat, width: 320 });
    await p.open();
    await p.waitFor('.live-room.ready', { timeout: 10e3 });

    await t.step('«💡 Идея»', async () => {
      await p.tap('[data-a=wish]');
      await p.waitFor('#wish');
      await p.audit('идея', { gender: 'f' });
      await p.type('#wish', 'Хочу лежанку у окна');
      await p.closeSheet();
      await p.tap('[data-a=wish]');
      const kept = await p.ev(() => document.getElementById('wish').value);
      t.check(kept === 'Хочу лежанку у окна', `слова не потерялись после закрытия: «${kept}»`, p);
      await p.tap('#sheet [data-x=ok]');
      const tt = await p.waitToast(/запомнил/);
      t.check(/запомнила/.test(tt), `тост кошки: «${tt}»`, p);
    });

    await t.step('🔔 сколько пишет в чат', async () => {
      await p.tap('[data-a=freq]');
      await p.waitFor('#sheet .freq-opt');
      await p.audit('частота', { gender: 'f' });
      await p.tap('#sheet .freq-opt[data-mode=daily]');
      await p.sheetClosed();
      await t.sleep(300);
      t.check((await p.text('.freq-chip')).includes('🌙'), `после «Раз в день» значок 🌙: ${await p.text('.freq-chip')}`, p);
      const tt = await p.toasts();
      t.note(`смена частоты: ${tt.join(' | ') || 'без тоста'}`);
      await p.tap('[data-a=freq]');
      await p.tap('#sheet .freq-opt[data-mode=normal]');
      await p.sheetClosed();
    });

    await t.step('звук и вся лента', async () => {
      const s0 = await p.text('.sound-btn');
      await p.tap('[data-a=toggleSound]');
      await p.waitToast(/Звук|звука/);
      t.check((await p.text('.sound-btn')) !== s0, 'значок звука сменился', p);
      sql(t.server, 'UPDATE pets SET clean = 20, sleep_until = 0 WHERE chat_id = ?', chat);
      for (let i = 0; i < 6; i++) await p.tap('[data-a=act][data-v=pet]').then(() => t.sleep(250));
      await p.open();
      if (await p.has('[data-a=feedAll]')) {
        const n = await p.ev(() => document.querySelectorAll('.feed li').length);
        await p.tap('[data-a=feedAll]');
        await t.sleep(300);
        const m = await p.ev(() => document.querySelectorAll('.feed li').length);
        t.check(m > n, `«Ещё N» показал всю ленту: ${n} → ${m}`, p);
        await p.audit('вся лента', { gender: 'f' });
      } else t.note('лента короче 6 строк — «Ещё» не появилось');
    });

    await t.step('название дома', async () => {
      await p.tap('.chat-back');
      await p.waitFor('.homes-head');
      if (await p.has('[data-a=nameHouse]')) {
        await p.tap('[data-a=nameHouse]');
        await p.waitFor('#houseName');
        await p.type('#houseName', 'Тёплая лежанка');
        await p.tap('#sheet [data-x=ok]');
        await p.waitToast(/Тёплая лежанка/);
        t.check((await p.text('.home-row')).includes('Тёплая лежанка'), 'название дома в списке', p);
        await p.audit('дом назван', { gender: 'f' });
      } else t.note('у Ани нет «Назвать дом» (не сердце дома)');
      await p.tap(`.home-row[data-v="${chat}"]`);
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
    });

    await t.step('переезд в другую группу', async () => {
      sql(t.server, 'UPDATE members SET affinity = 50 WHERE chat_id = ? AND user_id = ?', chat, 1301);
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      await p.tap('[data-a=moveCat]');
      await p.waitFor(`#sheet [data-to="${other}"]`);
      await p.audit('куда переехать', { gender: 'f' });
      await p.tap(`#sheet [data-to="${other}"]`);
      await p.waitFor('#sheet [data-y=yes]');
      await p.audit('точно унести?', { gender: 'f' });
      await p.tap('#sheet [data-y=yes]');
      const tt = await p.waitToast(/переехал/);
      t.check(/переехала/.test(tt), `тост переезда кошки: «${tt}»`, p);
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      await p.audit('на новом месте', { gender: 'f' });
      const st = await t.api(1301, 'Аня')(`/api/state?chat=${other}`);
      t.check(st.pet?.name === 'Мурка', 'кошка живёт в новой группе', p);
      const old = await t.api(1302, 'Боря')(`/api/state?chat=${chat}`);
      t.check(!old.pet && old.departed?.length, 'в старой группе коробка и «Уехали в другие группы»', p);
      const q = await t.player({ uid: 1302, name: 'Боря', chat });
      await q.open();
      await q.waitFor('.box-stage');
      await q.audit('старая группа после переезда');
      const dep = await q.text('.screen');
      t.check(/секрет/.test(dep), `кто унёс — секрет: ${dep.slice(0, 160)}`, q);
      const log = (await t.api(1302, 'Боря')(`/api/dev/log?chat=${chat}`)).log.map((l) => l.text);
      for (const l of log.slice(0, 3)) t.genderText('сообщение о переезде', l, 'f');
    });
  },
};
