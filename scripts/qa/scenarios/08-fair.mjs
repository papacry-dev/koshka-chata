// The monthly show: register, «Кто милее?» votes (+1 coin each, the day's limit), the categories lead to their tabs.
// Several homes of groups and pairs take part. The January leagues are in 99-new-year.
import { adopt, sql } from '../lib/seed.mjs';

/** A pair «на двоих» with an adopted kitten: returns its chat id. */
export async function pairHome(t, a, b, gender = 'f') {
  const A = t.api(a, 'Аня'), B = t.api(b, 'Боря');
  const { chat } = await A('/api/pair/create', {});
  const st = await A(`/api/state?chat=${chat}`);
  await B('/api/pair/join', { code: st.chat.invite });
  await A('/api/create', { chat, random: true, gender });
  await B('/api/warm', { chat });
  return chat;
}

export default {
  title: 'Выставка: записаться, «Кто милее?» до лимита (+1 🪙), категории ведут на вкладки, группы и пары',
  async run(t) {
    const homes = [];
    for (let i = 0; i < 4; i++) {
      const chat = t.chat();
      await adopt(t, chat, { a: [800 + i * 2, 'Аня'], b: [801 + i * 2, 'Боря'], gender: i % 2 ? 'm' : 'f', name: ['Мурка', 'Барсик', 'Ириска', 'Пушок'][i] });
      await t.api(800 + i * 2, 'Аня')('/api/fair/register', { chat });
      homes.push(chat);
    }
    const pair = await pairHome(t, 850, 851, 'm');
    await t.api(850, 'Аня')('/api/fair/register', { chat: pair });
    const mine = t.chat();
    await adopt(t, mine, { a: [860, 'Вика'], b: [861, 'Гоша'], gender: 'm', name: 'Тимофей' });
    const p = await t.player({ uid: 860, name: 'Вика', chat: mine, width: 320 });
    await p.open();
    await p.waitFor('.live-room.ready', { timeout: 10e3 });

    await t.step('вкладка выставки до записи', async () => {
      await p.tap('[data-a=tab][data-v=fair]');
      await p.waitFor('.hero.fair');
      await t.sleep(500);
      await p.audit('выставка, не записан', { gender: 'm' });
      t.check(await p.has('[data-a=fairRegister]'), 'есть «🏆 Участвовать»', p);
    });

    await t.step('записаться', async () => {
      await p.tap('[data-a=fairRegister]');
      await p.waitToast(/Записаны/);
      await p.waitFor('.fair-score');
      await p.audit('выставка, записан', { gender: 'm' });
    });

    await t.step('«Кто милее?» до конца голосов', async () => {
      const coins0 = (await t.api(860, 'Вика')(`/api/state?chat=${mine}`)).pet.coins;
      let votes = 0;
      for (let i = 0; i < 40; i++) {
        if (!(await p.has('.vote-card'))) break;
        await p.tap('.vote-card', null, { nth: i % 2 });
        votes++;
        await t.sleep(700);
      }
      const f = await t.api(860, 'Вика')(`/api/fair?chat=${mine}`);
      const coins1 = (await t.api(860, 'Вика')(`/api/state?chat=${mine}`)).pet.coins;
      t.check(f.votesToday === votes, `голосов засчитано ${f.votesToday}, нажатий ${votes}`, p);
      t.check(coins1 - coins0 === f.votesToday, `+1 🪙 за голос: ${coins0} → ${coins1} при ${f.votesToday} голосах`, p);
      t.check((await p.text('.coins')).includes(String(coins1)), `монеты наверху: ${await p.text('.coins')} (на сервере ${coins1})`, p);
      await p.audit('после голосов', { gender: 'm' });
      const left = await p.text('.vote-head ~ *, .card');
      t.note(`голосов ${votes}; на экране после: ${(await p.ev(() => [...document.querySelectorAll('.card')].find((c) => c.innerText.includes('Кто милее'))?.innerText || '')).replace(/\s+/g, ' ').slice(0, 140)}`);
      void left;
    });

    await t.step('двойное нажатие на кошку в «Кто милее?»', async () => {
      const chat = t.chat();
      await adopt(t, chat, { a: [870, 'Даша'], b: [871, 'Егор'], gender: 'f', name: 'Соня' });
      const q = await t.player({ uid: 870, name: 'Даша', chat });
      await q.open();
      await q.tap('[data-a=tab][data-v=fair]');
      await q.waitFor('.vote-card');
      await q.doubleTap('.vote-card');
      await t.sleep(1500);
      const f = await t.api(870, 'Даша')(`/api/fair?chat=${chat}`);
      t.check(f.votesToday === 1, `двойное нажатие = один голос (засчитано ${f.votesToday})`, q);
    });

    await t.step('категории ведут на свои вкладки', async () => {
      await p.tap('[data-a=tab][data-v=fair]');
      await p.waitFor('.fair-score');
      await p.tap('.fair-cat.pink');
      await p.waitFor('.shop-tabs');
      t.check(await p.has('.shop-tab.on[data-v=wear]'), '«Красота» → магазин, наряды', p);
      await p.tap('[data-a=tab][data-v=fair]');
      await p.waitFor('.fair-score');
      await p.tap('.fair-cat.orange');
      await p.waitFor('.my-games');
      await p.tap('[data-a=tab][data-v=fair]');
      await p.waitFor('.fair-score');
      await p.tap('.fair-cat.violet');
      await p.waitFor('.live-room');
      await p.tap('[data-a=tab][data-v=fair]');
      await p.waitFor('.fair-score');
      await p.toasts(); await p.opened();
      await p.tap('.fair-cat.blue');
      await t.sleep(500);
      const done = [...await p.toasts(), ...await p.opened()];
      t.check(done.length, '«Позвать своих» ничего не сделал', p);
    });

    await t.step('пара на выставке декабря', async () => {
      const q = await t.player({ uid: 850, name: 'Аня', chat: pair, width: 320 });
      await q.open();
      await q.tap('[data-a=tab][data-v=fair]');
      await q.waitFor('.fair-score');
      await t.sleep(500);
      await q.audit('выставка пары', { gender: 'm' });
      // December is one show for everyone: a pair reads its own words («Любовь дома») from January (FAIR_LEAGUES_FROM)
      const f = await t.api(850, 'Аня')(`/api/fair?chat=${pair}`);
      if (f.split) t.check((await q.text('.fair-score')).includes('Любовь дома'), 'у пары «Любовь дома»', q);
    });
    void sql;
  },
};
