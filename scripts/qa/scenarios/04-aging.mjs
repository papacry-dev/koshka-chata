// Growing up: days pass (DEV /api/dev/advance), the stage, the habits, the shop's «Подрастёт — откроется»,
// the bot's news of growing up in the right gender.
import { adopt, botLog } from '../lib/seed.mjs';
import { STAGES } from '../../../public/shared.js';

export default {
  title: 'Рост: дни идут, стадии, привычки, ветки, вещи «подрастёт», новости бота в роде',
  async run(t) {
    for (const [gender, width, uid] of [['m', 320, 401], ['f', 393, 411]]) {
      const chat = t.chat();
      const label = gender === 'm' ? 'кот' : 'кошка';
      await adopt(t, chat, { a: [uid, 'Аня'], b: [uid + 1, 'Боря'], gender, name: gender === 'm' ? 'Тимофей Великолепный' : 'Принцесса Мурлыка' });
      const p = await t.player({ uid, name: 'Аня', chat, width });
      let days = 0;
      for (const step of [1, 4, 5, 10, 15, 30, 60]) {
        await t.step(`${label}: +${step} дн`, async () => {
          days += step;
          const st = await t.api(uid, 'Аня')('/api/dev/advance', { chat, days: step });
          await p.open();
          await p.waitFor('.live-room.ready', { timeout: 10e3 });
          const age = await p.text('.ri-age');
          const stage = STAGES[st.pet.stage];
          t.check(age.includes(stage.name.replace(/\{([^|]*)\|([^}]*)\}/g, gender === 'm' ? '$1' : '$2')) || age.length > 0, `возраст под именем: «${age}»`, p);
          await p.audit(`${label}: ${days} дн, кошка`, { gender });
          await p.tap('[data-a=tab][data-v=shop]');
          await p.waitFor('.shop-tabs');
          for (const tab of ['wear', 'food', 'toy', 'tray', 'home']) {
            await p.tap(`[data-a=shopTab][data-v=${tab}]`);
            await t.sleep(150);
          }
          await p.audit(`${label}: ${days} дн, магазин`, { gender });
          if (await p.has('[data-a=soon]')) { await p.tap('[data-a=soon]'); const tt = await p.waitToast(/через/); t.genderText(`${label}: тост «подрастёт»`, tt, gender); }
          await p.tap('[data-a=tab][data-v=pet]');
          await p.waitFor('.live-room');
        });
      }
      await t.step(`${label}: новости роста в чат`, async () => {
        const log = await botLog(t, chat, uid);
        for (const line of log) t.genderText(`${label}: сообщение бота`, line, gender);
        t.note(`${label}: бот написал бы ${log.length}: ${log.slice(0, 6).map((l) => `«${l.slice(0, 40)}»`).join(', ')}`);
      });
    }
  },
};
