// Tapping the cat: purrs, energy, the upgrades sheet (buying), a level-up with its reward.
import { adopt, sql } from '../lib/seed.mjs';
import { CLICK_LEVELS } from '../../../public/shared.js';

export default {
  title: 'Тапы: мурр и энергия, «Улучшить», новый уровень и награда',
  async run(t) {
    const chat = t.chat();
    await adopt(t, chat, { a: [701, 'Аня'], b: [702, 'Боря'], gender: 'f', name: 'Мурка' });
    const p = await t.player({ uid: 701, name: 'Аня', chat, width: 320 });
    await p.open();
    await p.waitFor('.live-room.ready', { timeout: 10e3 });

    await t.step('тапы по кошке', async () => {
      const before = (await t.api(701, 'Аня')(`/api/state?chat=${chat}`)).clicker;
      const box = await p.find('.live-actor');
      for (let i = 0; i < 25; i++) { await p.clickAt(box.x, box.y - box.h * 0.1); await t.sleep(40); }
      await t.sleep(2200);
      const after = (await t.api(701, 'Аня')(`/api/state?chat=${chat}`)).clicker;
      t.check(after.total > before.total, `тапы дошли до сервера: мурр ${before.total} → ${after.total}`, p);
      t.check(after.energy < before.energy, `энергия тратится: ${before.energy} → ${after.energy}`, p);
      await p.audit('после тапов', { gender: 'f' });
    });

    await t.step('улучшения', async () => {
      sql(t.server, 'UPDATE clicker SET purrs = 100000 WHERE pet_id = (SELECT id FROM pets WHERE chat_id = ?)', chat);
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      await p.tap('[data-a=upgrades]');
      await p.waitFor('#sheet:not(.hidden) .up-list');
      await p.audit('улучшения', { gender: 'f' });
      const lv = await p.text('#sheet .item2:first-child small');
      await p.tap('#sheet [data-up=paw]');
      await t.sleep(900);
      const lv2 = await p.text('#sheet .item2:first-child small');
      t.check(lv !== lv2, `уровень ладони вырос: ${lv} → ${lv2}`, p);
      await p.audit('после покупки улучшения', { gender: 'f' });
      await p.closeSheet();
    });

    await t.step('новый уровень', async () => {
      const next = CLICK_LEVELS[1].from;
      sql(t.server, 'UPDATE clicker SET total = ? WHERE pet_id = (SELECT id FROM pets WHERE chat_id = ?)', next - 5, chat);
      const coins0 = (await t.api(701, 'Аня')(`/api/state?chat=${chat}`)).pet.coins;
      await p.open();
      await p.waitFor('.live-room.ready', { timeout: 10e3 });
      const box = await p.find('.live-actor');
      for (let i = 0; i < 6; i++) { await p.clickAt(box.x, box.y - box.h * 0.1); await t.sleep(60); }
      const party = await p.waitFor('.click-levelup', { timeout: 6e3 }).then(() => true, () => false);
      t.check(party, 'праздник нового уровня на экране', p);
      if (party) await p.audit('новый уровень', { gender: 'f' });
      await t.sleep(1500);
      const st = await t.api(701, 'Аня')(`/api/state?chat=${chat}`);
      t.check(st.clicker.level >= 2, `уровень ${st.clicker.level}`, p);
      t.check(st.pet.coins >= coins0 + 50, `награда за уровень: монет ${coins0} → ${st.pet.coins}`, p);
      t.check(st.feed.some((f) => f.kind === 'level'), 'в ленте строка о новом уровне', p);
    });
  },
};
