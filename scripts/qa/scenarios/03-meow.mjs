// «Мяу»: every kind of request on the screen of a кот and a кошка, answered in the app (for three people where
// three are needed); the pill in «Твои котики»; the bot's words in the chat (DEV log) in the right gender.
import { adopt, botLog, sql } from '../lib/seed.mjs';

const KINDS = ['food', 'play', 'cuddle', 'litter', 'sleep', 'door', 'stuck', 'praise'];

export default {
  title: '«Мяу»: все виды, отклик в игре, трое на ручки, «Мяу!» в списке, слова бота в роде',
  async run(t) {
    for (const [gender, width] of [['m', 393], ['f', 320]]) {
      const chat = t.chat();
      const ids = gender === 'm' ? [301, 302, 303] : [311, 312, 313];
      await adopt(t, chat, { a: [ids[0], 'Аня'], b: [ids[1], 'Боря'], gender, name: gender === 'm' ? 'Пушок' : 'Мурка' });
      await t.api(ids[2], 'Вика')(`/api/state?chat=${chat}`);
      const p = await t.player({ uid: ids[0], name: 'Аня', chat, width });
      const helpers = [await t.player({ uid: ids[1], name: 'Боря', chat, width }), await t.player({ uid: ids[2], name: 'Вика', chat, width })];
      const label = gender === 'm' ? 'кот' : 'кошка';
      for (const kind of KINDS) {
        await t.step(`${label}: «мяу» ${kind}`, async () => {
          // a meow the cat cannot be helped with (full, clean tray, asleep) would be refused: the needs go down first
          sql(t.server, 'UPDATE pets SET hunger = 30, clean = 30, energy = 60, sleep_until = 0, offended_until = 0 WHERE chat_id = ?', chat);
          // three «мяу» a day (wantsLeft): the day's tally starts again, or the DEV button silently makes none
          sql(t.server, 'UPDATE chats SET post_n = 0, post_extra = 0, post_quiet = 0 WHERE chat_id = ?', chat);
          await t.api(ids[0], 'Аня')('/api/dev/meow', { chat, kind });
          await p.open();
          await p.waitFor('.want-banner');
          await p.audit(`${label}: баннер ${kind}`, { gender });
          const need = (await t.api(ids[0], 'Аня')(`/api/state?chat=${chat}`)).pet.want?.need || 1;
          if (await p.has('.want-banner [data-a=wantGames]')) {
            // a «мяу» answered by a mini-game (the play one): its button leads to «Игры», any game there answers it
            await p.tap('.want-banner [data-a=wantGames]');
            await p.waitFor('.my-games', { timeout: 8e3 });
            await p.audit(`${label}: «мяу» ${kind} на вкладке игр`, { gender });
            const api = t.api(ids[0], 'Аня');
            const { sid } = await api('/api/game/start', { chat, game: 'power' });
            await t.sleep(2600);
            await api('/api/game/finish', { sid, score: 200 });
            const st = await api(`/api/state?chat=${chat}`);
            t.check(!st.pet.want || st.pet.want.status === 'done' || st.pet.want.mine, `«${kind}» не закрылся мини-игрой: ${JSON.stringify(st.pet.want)?.slice(0, 160)}`, p);
            await p.tap('[data-a=tab][data-v=pet]');
            return;
          }
          await p.tap('.want-banner [data-a=want]');
          const toast = await p.waitToast(/./, 4e3).catch(() => null);
          t.check(toast, `после отклика на «${kind}» нет тоста`, p);
          if (toast) t.genderText(`${label}: тост ${kind}`, toast, gender);
          if (need > 1) {
            t.check(await p.has('.want-banner', 'нужно ещё'), `«${kind}» ждёт ещё людей`, p);
            for (const h of helpers.slice(0, need - 1)) {
              await h.open();
              await h.waitFor('.want-banner [data-a=want]');
              await h.tap('.want-banner [data-a=want]');
              await h.waitToast(/./, 4e3).catch(() => t.check(false, `${h.name}: нет тоста после отклика`, h));
            }
          }
          const st = await t.api(ids[0], 'Аня')(`/api/state?chat=${chat}`);
          t.check(!st.pet.want || st.pet.want.status === 'done' || st.pet.want.responders?.length >= need, `«${kind}» не закрылся: ${JSON.stringify(st.pet.want)?.slice(0, 160)}`, p);
          await p.audit(`${label}: после отклика ${kind}`, { gender });
        });
      }

      await t.step(`${label}: «Мяу!» в «Твоих котиках»`, async () => {
        sql(t.server, 'UPDATE pets SET hunger = 30, sleep_until = 0 WHERE chat_id = ?', chat);
        sql(t.server, 'UPDATE chats SET post_n = 0, post_extra = 0, post_quiet = 0 WHERE chat_id = ?', chat);
        await t.api(ids[0], 'Аня')('/api/dev/meow', { chat, kind: 'food' });
        const h = helpers[1];
        await h.open({ chat: undefined }, { path: `/?dev=1&uid=${ids[2]}&name=${encodeURIComponent('Вика')}` });
        // the last home opens by itself; the list is one tap back
        if (!(await h.has('.homes-head'))) await h.tap('.chat-back');
        await h.waitFor('.homes-head');
        t.check(await h.has('.home-pill.hot', 'Мяу'), 'в списке домов «🍽 Мяу!» у того, кто не откликнулся', h);
        await h.audit(`${label}: список домов`, { gender });
      });

      await t.step(`${label}: что бот написал бы в чат`, async () => {
        const log = await botLog(t, chat, ids[0]);
        t.check(log.length > 0, 'бот ничего не написал бы в чат', p);
        for (const line of log) t.genderText(`${label}: сообщение бота`, line, gender);
        t.note(`${label}: сообщений бота ${log.length}: ${log.slice(0, 4).map((l) => `«${l.slice(0, 50)}»`).join(', ')}`);
      });
    }
  },
};
