// «Котёнок на двоих»: the first one makes a home for two, the invite is there after every action, the half comes by the
// link, both caress the kitten, the texts of a pair never speak of a chat.
import { sql } from '../lib/seed.mjs';

// a pair has no group chat: words like these on its screens are a slip («Позвать чат», «Лента чата», «кошка этого чата»)
const CHAT_WORDS = /(^|[^А-Яа-яЁё])(чат|чата|чату|чатом|чате|чаты|чатов|группа|группы|группе|группу)(?![А-Яа-яЁё])/gi;
// «из других чатов» under «Кто милее?»: December's show is one for everyone (from January a pair has its own, FAIR_LEAGUES_FROM)
const ALLOWED = /Кошк[аиуе] чата|Тестовый чат|в другую группу|Отнести в другую группу|Добавить бота в группу|👥 Группы|Оценить группы|среди групп|ряд группы|участников из других чатов/;

function chatWords(text) {
  const out = [];
  for (const m of text.matchAll(CHAT_WORDS)) {
    const around = text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 30).replace(/\s+/g, ' ');
    if (!ALLOWED.test(around)) out.push(around);
  }
  return out;
}

export default {
  title: '«На двоих»: создать, позвать (ссылка после каждого действия), половинка приходит, оба ласкают, тексты без «чата»',
  async run(t) {
    const a = await t.player({ uid: 1001, name: 'Аня', width: 320 });
    let invite = null, chat = null;

    const checkWords = async (p, where) => {
      const text = await p.ev(() => document.body.innerText);
      for (const w of chatWords(text)) t.check(false, `${where}: у пары «чат/группа»: …${w}…`, p);
    };
    /** «💌 Позвать половинку» must lead somewhere while the half has not come: a share window or a copied link with the code. */
    const inviteWorks = async (where) => {
      const btn = await a.find('[data-a=sharePair]');
      if (!t.check(btn.found, `${where}: нет кнопки «Позвать половинку»`, a)) return;
      await a.opened(); await a.toasts();
      await a.tap('[data-a=sharePair]');
      await t.sleep(400);
      const opened = await a.opened(), toasts = await a.toasts();
      const link = opened.map((u) => decodeURIComponent(u)).find((u) => /invite=/.test(u));
      t.check(link && (!invite || link.includes(`invite=${invite}`)), `${where}: «Позвать половинку» не дал ссылку с приглашением (окна: ${opened.join(' | ') || 'нет'}, тосты: ${toasts.join(' | ') || 'нет'})`, a);
      if (await a.has('[data-a=copyPair]')) {
        await a.tap('[data-a=copyPair]');
        await t.sleep(300);
        const clip = await a.clipboard();
        t.check(clip.some((c) => /invite=/.test(c)), `${where}: «Скопировать ссылку» не скопировал приглашение (${clip.join(' | ') || 'пусто'})`, a);
      }
    };

    await t.step('первый визит: котёнок на двоих', async () => {
      await a.open({ chat: undefined }, { path: `/?dev=1&uid=1001&name=${encodeURIComponent('Аня')}` });
      await a.waitFor('.screen');
      await a.audit('первый визит');
      await a.tapText('Котёнок на двоих');
      await a.waitFor('.invite-card');
      const st = await a.ev(() => JSON.parse(localStorage.getItem('chat')));
      chat = st;
      const state = await t.api(1001, 'Аня')(`/api/state?chat=${chat}`);
      invite = state.chat.invite;
      t.check(invite, 'у пары есть код приглашения', a);
      await checkWords(a, 'коробка пары');
      await a.audit('коробка пары');
      await inviteWorks('коробка пары');
    });

    await t.step('открыть коробку до половинки', async () => {
      await a.tapText('Открыть коробку');
      await a.waitFor('.warm-slots');
      await checkWords(a, 'котёнок пары');
      await a.audit('котёнок пары, ждёт половинку');
      await inviteWorks('котёнок до половинки');
      await a.tap('[data-a=reroll]');
      await t.sleep(500);
      await inviteWorks('после «Другой»');
      await a.tap('[data-a=rename]');
      await a.waitFor('#newName');
      await a.type('#newName', 'Пломбир');
      await a.tap('[data-x=ok]');
      await a.waitToast(/Пломбир/);
      await inviteWorks('после «Имя»');
      await a.open();
      await a.waitFor('.warm-slots');
      await inviteWorks('после перезагрузки');
    });

    const b = await t.player({ uid: 1002, name: 'Боря', width: 393 });
    await t.step('половинка приходит по ссылке', async () => {
      await b.open({}, { path: `/?dev=1&uid=1002&name=${encodeURIComponent('Боря')}&invite=${invite}` });
      await b.waitFor('.screen', { text: 'зовёт' });
      await b.audit('приглашение у половинки');
      await checkWords(b, 'приглашение');
      await b.tapText('Открыть коробку');
      await b.waitToast(/общий котёнок/);
      await b.waitFor('.warm-slots, .live-room');
      await checkWords(b, 'котёнок у половинки');
      await b.audit('котёнок у половинки');
      const st = await t.api(1002, 'Боря')(`/api/state?chat=${chat}`);
      t.check(st.chat.members?.length === 2, `в паре двое: ${JSON.stringify(st.chat.members)}`, b);
    });

    await t.step('оба ласкают — котёнок дома', async () => {
      if (await b.has('[data-a=warm]')) { await b.tap('[data-a=warm]'); await b.waitToast(/./); }
      await a.open();
      if (await a.has('[data-a=warm]')) { await a.tap('[data-a=warm]'); await a.waitToast(/./); }
      const st = await t.api(1001, 'Аня')(`/api/state?chat=${chat}`);
      t.check(st.pet.status === 'alive', `после двух ласк котёнок дома, а статус ${st.pet.status}`, a);
      await a.open();
      await a.waitFor('.live-room.ready', { timeout: 10e3 });
      const g = st.pet.gender;
      t.check(!(await a.has('.invite-card')), 'после прихода половинки приглашения больше нет', a);
      await a.audit('комната пары', { gender: g });
      await checkWords(a, 'комната пары');
      t.check(await a.has('.feed', ''), 'лента дома есть', a);
      t.check((await a.text('.pet-panel')).includes('Лента дома'), 'у пары «Лента дома», а не «Лента чата»', a);
      const games = await a.text('#catGames');
      t.check(games.includes('1 очко = 2 мурр 💞'), `у пары в «🎮 Мини-игры» «1 очко = 2 мурр 💞»: ${games.replace(/\s+/g, ' ').slice(0, 90)}`, a);
      for (const tab of ['games', 'fair', 'shop']) {
        await a.tap(`[data-a=tab][data-v=${tab}]`);
        await t.sleep(900);
        await a.audit(`пара: ${tab}`, { gender: g });
        await checkWords(a, `пара: ${tab}`);
      }
      await a.tap('[data-a=tab][data-v=pet]');
      sql(t.server, 'UPDATE chats SET post_n = 0, post_extra = 0, post_quiet = 0 WHERE chat_id = ?', chat);
      sql(t.server, 'UPDATE pets SET hunger = 30, sleep_until = 0 WHERE chat_id = ?', chat);
      await t.api(1001, 'Аня')('/api/dev/meow', { chat, kind: 'cuddle' });
      await a.open();
      await a.waitFor('.want-banner');
      await a.tap('.want-banner [data-a=want]');
      await a.waitToast(/./);
      await checkWords(a, '«мяу» пары');
      await a.audit('«мяу» пары', { gender: g });
      const log = (await t.api(1001, 'Аня')(`/api/dev/log?chat=${chat}`)).log.map((l) => l.text);
      for (const line of log) { t.genderText('пара: сообщение бота', line, g); for (const w of chatWords(line)) t.check(false, `сообщение бота паре с «чат»: …${w}…`); }
    });

    await t.step('чужой не войдёт в пару', async () => {
      const c = await t.player({ uid: 1003, name: 'Вика' });
      await c.open({}, { path: `/?dev=1&uid=1003&name=${encodeURIComponent('Вика')}&chat=${chat}` });
      await c.waitFor('.screen, .boot-text');
      const text = await c.ev(() => document.body.innerText);
      t.check(/чужой котёнок|Твои котики|шуршит/.test(text), `чужой видит отказ или свои дома: «${text.slice(0, 120)}»`, c);
      await c.open({}, { path: `/?dev=1&uid=1003&name=${encodeURIComponent('Вика')}&invite=${invite}` });
      await c.waitFor('.screen');
      await c.audit('полная пара для третьего');
      t.check(/Завести своего на двоих/.test(await c.ev(() => document.body.innerText)), 'третьему предлагают завести свою пару', c);
    });
  },
};
