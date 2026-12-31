// The author's side: «Кошкин дом» (admin.html) and the statistics (stats.html) for an admin of ADMIN_IDS, refusals for
// everyone else; the New Year gift sent from «Кошкин дом» and opened in a home (the first one opens it, a later one sees
// who did), for a кот and a кошка.
import { adopt } from '../lib/seed.mjs';

export default {
  title: 'Автор: «Кошкин дом», статистика, отказ не-админу; новогодний подарок: разослать, открыть, надеть',
  async run(t) {
    const chatM = t.chat(), chatF = t.chat();
    await adopt(t, chatM, { a: [1101, 'Аня'], b: [1102, 'Боря'], gender: 'm', name: 'Барсик' });
    await adopt(t, chatF, { a: [1103, 'Вика'], b: [1104, 'Гоша'], gender: 'f', name: 'Мурка' });

    await t.step('не-админ: отказ на «Кошкин дом» и статистике', async () => {
      const p = await t.player({ uid: 1101, name: 'Аня', width: 393 });
      await p.open({}, { path: '/admin.html?dev=1&uid=1101', ready: 'body', settle: 1200 });
      const text = await p.ev(() => document.body.innerText);
      t.check(/только для автора|Не открылось/.test(text), `«Кошкин дом» для не-админа: «${text.slice(0, 120)}»`, p);
      await p.audit('«Кошкин дом» не-админу');
      const r = await fetch(`${t.server.base}/api/stats?p=7d`, { headers: { 'x-dev-user': '1101:A' } });
      t.check(r.status === 403, `/api/stats не-админу: ${r.status}`, p);
      await p.open({}, { path: '/stats.html', ready: 'body', settle: 1500 });
      await p.audit('статистика без ссылки');
      t.note(`статистика без ссылки: «${(await p.ev(() => document.body.innerText)).slice(0, 100).replace(/\s+/g, ' ')}»`);
      t.allow(/403 \/api\/stats/);
      t.flush('отказ');
      t.allow();
    });

    await t.step('админ: «Кошкин дом» и подарок', async () => {
      const p = await t.player({ uid: t.ADMIN, name: 'Автор', width: 393 });
      await p.open({}, { path: `/admin.html?dev=1&uid=${t.ADMIN}`, ready: '#page section, #page .fact, #gift', settle: 1200 });
      await p.audit('«Кошкин дом»');
      t.check(await p.has('#gift'), 'на странице автора есть раздел подарка', p);
      const giftText = await p.text('#gift');
      t.note(`подарок до рассылки: ${giftText.replace(/\s+/g, ' ').slice(0, 200)}`);
      await p.tap('[data-gift=ask]');
      await p.tap('[data-gift=send]');
      await t.sleep(800);
      const after = await p.text('#gift');
      t.check(/Разослан|разослан|отправлен|Открыли|открыли/i.test(after), `после «Да, разослать»: ${after.replace(/\s+/g, ' ').slice(0, 200)}`, p);
      await p.audit('подарок разослан');
      const log = (await t.api(1101, 'Аня')(`/api/dev/log?chat=${chatM}`)).log.map((l) => l.text);
      t.check(log.some((l) => /подарок/i.test(l)), `в чат кота ушло сообщение о подарке: ${log[0]}`, p);
      for (const l of log.filter((x) => /подарок/i.test(x))) t.genderText('сообщение о подарке коту', l, 'm');
      const logF = (await t.api(1103, 'Вика')(`/api/dev/log?chat=${chatF}`)).log.map((l) => l.text);
      for (const l of logF.filter((x) => /подарок/i.test(x))) t.genderText('сообщение о подарке кошке', l, 'f');
    });

    for (const [chat, uid, other, gender] of [[chatM, 1101, 1102, 'm'], [chatF, 1103, 1104, 'f']]) {
      await t.step(`${gender === 'm' ? 'кот' : 'кошка'}: открыть подарок`, async () => {
        const p = await t.player({ uid, name: 'Аня', chat, width: gender === 'm' ? 393 : 320 });
        await p.open();
        await p.waitFor('.gift-overlay', { timeout: 8e3 });
        await t.sleep(600);
        await p.audit('коробка с подарком', { gender });
        await p.tap('.gift-box');
        await t.sleep(2500);
        await p.audit('подарок открыт', { gender });
        const text = await p.text('.gift-overlay');
        t.note(`${gender}: открытый подарок: ${text.replace(/\s+/g, ' ').slice(0, 160)}`);
        const wear = await p.find('.gift-actions button', 'Надеть');
        if (wear.found) {
          await p.tap('.gift-actions button', 'Надеть');
          await p.waitToast(/Надето/);
          const st = await t.api(uid, 'Аня')(`/api/state?chat=${chat}`);
          t.check(Object.values(st.pet.equipped).some((id) => /^winter_/.test(id)), `подарок надет: ${JSON.stringify(st.pet.equipped)}`, p);
        } else {
          await p.tap('.gift-x').catch(() => {});
        }
        await p.waitFor('.gift-overlay', { gone: true, timeout: 5e3 }).catch(() => t.check(false, 'подарок не закрылся', p));
        await p.audit('после подарка', { gender });
        const q = await t.player({ uid: other, name: 'Боря', chat, width: 393 });
        await q.open();
        await t.sleep(1500);
        if (await q.has('.gift-overlay')) {
          const seen = await q.text('.gift-overlay');
          t.check(/открыл/.test(seen), `второй видит, кто открыл: «${seen.replace(/\s+/g, ' ').slice(0, 120)}»`, q);
          await q.audit('подарок глазами второго', { gender });
          // ✕ is «not now»: the box waits for the next visit; the box itself shows what was inside, once
          await q.tap('.gift-box');
          await q.waitFor('.gift-actions button', { timeout: 4e3 });
          await q.audit('подарок глазами второго, открыт', { gender });
          await q.tap('.gift-actions button', 'Потом');
        } else t.note(`${gender}: второй не увидел, кто открыл подарок`);
        const st = await t.api(other, 'Боря')(`/api/state?chat=${chat}`);
        await q.open();
        await t.sleep(1200);
        t.check(!(await q.has('.gift-overlay')), 'подарок показывается второму только один раз', q);
        t.check(!st.gift || st.gift.by, 'после открытия state.gift говорит, кто открыл', q);
      });
    }

    await t.step('статистика автора по ссылке', async () => {
      const api = t.api(t.ADMIN, 'Автор');
      await api('/api/dev/stats-seed', { days: 30 });
      const { url } = await api('/api/dev/stats-link');
      const p = await t.player({ uid: t.ADMIN, name: 'Автор', width: 393 });
      await p.open({}, { path: url, ready: 'main, #app, body', settle: 2500 });
      await p.audit('статистика 393');
      const links = await p.ev(() => [...document.querySelectorAll('a[href], button')].map((b) => (b.innerText || '').trim()).filter(Boolean).slice(0, 30));
      t.note(`статистика: кнопки ${links.slice(0, 12).join(' · ')}`);
      // periods: each one, then back and forward through the browser's history
      const periods = await p.ev(() => [...document.querySelectorAll('[data-p], [data-period], .periods button, nav button')].map((b) => b.innerText.trim()).filter(Boolean));
      for (const name of periods.slice(0, 4)) { await p.tap(null, name).catch(() => {}); await t.sleep(900); }
      await p.audit('статистика после периодов');
      const before = await p.ev(() => location.href);
      await p.ev(() => history.back());
      await t.sleep(1200);
      await p.ev(() => history.forward());
      await t.sleep(1200);
      t.check((await p.ev(() => location.href)) === before, 'назад-вперёд вернули тот же период', p);
      await p.audit('статистика после назад-вперёд');
      await p.viewport(320);
      await t.sleep(600);
      await p.audit('статистика 320');
      await p.viewport(1280, 900);
      await t.sleep(600);
      await p.audit('статистика 1280');
    });
  },
};
