// A group gets a kitten: the box, the constructor (a tom on purpose), two people caress it, it stays.
export default {
  title: 'Группа: коробка, конструктор, ласка двумя, «Приютили!»',
  async run(t) {
    const chat = t.chat();
    const a = await t.player({ uid: 101, name: 'Мурка', chat });
    const b = await t.player({ uid: 102, name: 'Барсик', chat, width: 320 });

    await t.step('коробка у первого игрока', async () => {
      await a.open();
      await a.waitFor('.box-stage', { text: 'шуршит' });
      await a.audit('коробка');
      await a.tapText('Открыть коробку');
      await a.waitFor('.warm-slots');
      t.check(await a.has('.ws-who', 'Мурка'), 'кто открыл коробку, тот уже приласкал котёнка', a);
      t.check(!(await a.has('[data-a=warm]')), 'у открывшего нет второй кнопки «Приласкать»', a);
    });

    await t.step('конструктор: собрать кота', async () => {
      await a.tapText('Собрать');
      await a.waitFor('.ctor-preview');
      await a.tapText('Котик');
      await a.tap('.swatch', null, { nth: 3 });
      await a.audit('конструктор');
      await a.tapText('Готово');
      await a.waitFor('.warm-slots');
      const st = await t.api(101, 'Мурка')(`/api/state?chat=${chat}`);
      t.check(st.pet.gender === 'm', `после «Котик» в конструкторе кот, а пришло ${st.pet.gender}`, a);
      t.check(st.pet.breed === '', 'собранный своими руками без породы', a);
      await a.audit('коробка с котом', { gender: 'm' });
    });

    await t.step('имя котёнка до приюта', async () => {
      await a.tapText('Имя');
      await a.waitFor('#newName');
      await a.type('#newName', 'Барсик');
      await a.tap('[data-x=ok]');
      await a.waitToast('Барсик');
      t.check((await a.text('.pet-name')).includes('Барсик'), 'новое имя на экране', a);
      await a.tapText('Имя');
      await a.waitFor('#newName');
      await a.type('#newName', '   ');
      await a.tap('[data-x=ok]');
      await a.waitToast(/пуст/);
      await a.closeSheet();
    });

    await t.step('второй игрок ласкает на 320 px', async () => {
      await b.open();
      await b.waitFor('.warm-slots');
      await b.audit('коробка у второго', { gender: 'm' });
      t.check(await b.has('[data-a=warm]'), 'у второго есть «Приласкать»', b);
      await b.tap('[data-a=warm]');
      const toast = await b.waitToast(/Приютили/);
      t.check(/кот чата/.test(toast), `тост о приюте для кота: «${toast}»`, b);
      await b.waitFor('.live-room');
      await b.waitFor('.live-room.ready', { timeout: 10e3 });
      await b.audit('комната после приюта', { gender: 'm' });
    });

    await t.step('первый видит, что котёнка приютили', async () => {
      await a.open();
      await a.waitFor('.live-room.ready', { timeout: 10e3 });
      const feed = await a.text('.feed');
      t.check(/приласкал\(а\) котёнка/.test(feed), 'в ленте ласка', a);
      await a.audit('комната у первого', { gender: 'm' });
      const log = (await t.api(101, 'Мурка')(`/api/dev/log?chat=${chat}`)).log.map((l) => l.text);
      t.check(log.some((l) => /стикер|теперь дома/.test(l)), `бот написал бы о приюте: ${log.slice(0, 3).join(' | ')}`, a);
    });
  },
};
