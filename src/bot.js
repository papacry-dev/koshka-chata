import { config } from './config.js';
import { tg, appLink, setBotUsername, getBotUsername } from './telegram.js';
import { STAGES, BRANCHES } from '../public/shared.js';

const isGroup = (chat) => chat.type === 'group' || chat.type === 'supergroup';

export function createNotifier(getGame) {
  // Queue messages so a burst (e.g. weekly results for many chats) respects Telegram rate limits.
  const queue = [];
  let running = false;
  async function pump() {
    if (running) return;
    running = true;
    while (queue.length) {
      const { chatId, text, button } = queue.shift();
      try {
        await tg('sendMessage', {
          chat_id: chatId, text,
          reply_markup: button ? { inline_keyboard: [[{ text: `🐾 ${button}`, url: appLink(chatId) }]] } : undefined,
        });
      } catch (e) {
        if (e.code === 403 || /chat not found|kicked|not a member/i.test(e.message)) getGame().setBotActive(chatId, false);
        else if (e.code === 429) { queue.unshift({ chatId, text, button }); await sleep((e.parameters?.retry_after || 3) * 1000); }
        else if (e.parameters?.migrate_to_chat_id) {
          getGame().migrateChat(chatId, e.parameters.migrate_to_chat_id);
          queue.unshift({ chatId: e.parameters.migrate_to_chat_id, text, button });
        } else console.error('notify failed', chatId, e.message);
      }
      await sleep(60);
    }
    running = false;
  }
  return (chatId, text, opts = {}) => {
    if (!config.botToken) { console.log(`[notify ${chatId}] ${text.replace(/\n/g, ' | ')}`); return; }
    queue.push({ chatId, text, button: opts.button });
    pump();
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function startBot(game) {
  if (!config.botToken) { console.log('BOT_TOKEN не задан — бот выключен (режим разработки)'); return; }
  const me = await tg('getMe');
  setBotUsername(me.username);
  console.log(`Бот @${me.username} запущен`);

  await tg('setMyCommands', { commands: [
    { command: 'pet', description: 'Питомец чата' },
    { command: 'top', description: 'Турнир чатов недели' },
    { command: 'help', description: 'Как играть' },
  ] }).catch((e) => console.error(e.message));
  if (config.publicUrl) {
    await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Питомец', web_app: { url: config.publicUrl } } })
      .catch((e) => console.error(e.message));
  }

  setInterval(() => { try { game.tick(); } catch (e) { console.error('tick', e); } }, 5 * 60e3);
  setTimeout(() => { try { game.tick(); } catch (e) { console.error('tick', e); } }, 5e3);

  let offset = 0;
  for (;;) {
    try {
      const updates = await tg('getUpdates', { offset, timeout: 30, allowed_updates: ['message', 'my_chat_member'] });
      for (const u of updates) {
        offset = u.update_id + 1;
        try { await handleUpdate(game, u); } catch (e) { console.error('update', e); }
      }
    } catch (e) {
      console.error('polling', e.message);
      await sleep(3000);
    }
  }
}

const openButton = (chatId, text = '🐾 Открыть питомца') => ({ inline_keyboard: [[{ text, url: appLink(chatId) }]] });

async function handleUpdate(game, u) {
  if (u.my_chat_member) {
    const { chat, new_chat_member: m } = u.my_chat_member;
    if (!isGroup(chat)) return;
    if (['member', 'administrator'].includes(m.status)) {
      const existed = game.getChat(chat.id);
      game.upsertChat(chat.id, chat.title);
      if (!existed) {
        await tg('sendMessage', {
          chat_id: chat.id,
          text: '🥚 Привет! Я принёс вашему чату загадочное яйцо...\n\nСоздайте своего питомца (или доверьтесь случаю), согрейте яйцо вместе — и растите его всем чатом:\n🍖 кормите и играйте — у каждого свой лимит в день\n🏆 соревнуйтесь с другими чатами в мини-играх\n🎪 побеждайте на ежемесячной ярмарке питомцев\n\nЕсли питомца забросить — он уйдёт. Заботьтесь вместе!',
          reply_markup: openButton(chat.id, '🥚 Создать питомца'),
        });
      }
    } else if (['left', 'kicked'].includes(m.status)) {
      game.setBotActive(chat.id, false);
    }
    return;
  }

  const msg = u.message;
  if (!msg) return;
  if (msg.migrate_to_chat_id) { game.migrateChat(msg.chat.id, msg.migrate_to_chat_id); return; }
  const text = msg.text || '';
  const cmd = /^\/(\w+)(@\w+)?/.exec(text);
  if (cmd && cmd[2] && cmd[2].slice(1).toLowerCase() !== getBotUsername().toLowerCase()) return;
  const command = cmd?.[1];

  if (msg.chat.type === 'private') {
    await tg('sendMessage', {
      chat_id: msg.chat.id,
      text: '🐾 «Питомец чата» — общий тамагочи для вашей группы!\n\n1. Добавь меня в групповой чат\n2. Создайте питомца и согрейте яйцо вместе\n3. Кормите, играйте, растите его всем чатом и соревнуйтесь с другими чатами\n\nКнопка «Питомец» внизу покажет всех твоих питомцев.',
      reply_markup: { inline_keyboard: [[{ text: '➕ Добавить в группу', url: `https://t.me/${getBotUsername()}?startgroup=pet` }]] },
    });
    return;
  }
  if (!isGroup(msg.chat)) return;

  game.upsertChat(msg.chat.id, msg.chat.title);
  if (msg.from && !msg.from.is_bot) game.touchMember(msg.chat.id, msg.from);
  if (!command) { game.onChatMessage(msg.chat.id); return; }

  if (command === 'pet' || command === 'start') {
    const pet = game.getPet(msg.chat.id);
    let t;
    if (!pet) t = '🥚 У чата пока нет питомца. Создайте его!';
    else if (pet.status === 'egg') t = `🥚 Яйцо «${pet.name}» ждёт, когда его согреют!`;
    else {
      const b = BRANCHES[pet.branch];
      t = `${Date.now() < pet.sleep_until ? '😴' : '🐾'} ${pet.name} · ${STAGES[pet.stage].name}${pet.branch ? ` · ${b.emoji} ${b.name}` : ''}\n🍖 ${Math.round(pet.hunger)}  😊 ${Math.round(pet.mood)}  🛁 ${Math.round(pet.clean)}  ⚡ ${Math.round(pet.energy)}  ❤️ ${Math.round(pet.health)}\n🪙 ${pet.coins} в копилке`;
    }
    await tg('sendMessage', { chat_id: msg.chat.id, text: t, reply_markup: openButton(msg.chat.id) });
  } else if (command === 'top') {
    const t = game.tournament(msg.chat.id, msg.from?.id);
    const lines = t.top.map((r) => `${['🥇', '🥈', '🥉'][r.rank - 1] || `${r.rank}.`} ${r.title} — ${r.score}`);
    let text = `🏆 Турнир чатов этой недели\n\n${lines.join('\n') || 'Пока никто не играл — станьте первыми!'}`;
    if (t.mine && t.mine.rank > 10) text += `\n…\n${t.mine.rank}. Вы — ${t.mine.score}`;
    await tg('sendMessage', { chat_id: msg.chat.id, text, reply_markup: openButton(msg.chat.id, '🎮 Играть за свой чат') });
  } else if (command === 'help') {
    await tg('sendMessage', {
      chat_id: msg.chat.id,
      text: '📖 Как играть\n\n• У каждого участника в день: 4 кормления, 2 купания, 3 игры с питомцем, 1 лекарство — заботьтесь вместе\n• Мини-игры дают питомцу силу/ловкость, монеты в копилку и очки чату в недельном турнире (считаются 5 лучших игроков чата)\n• Монеты тратятся на наряды в магазине\n• Раз в месяц — ярмарка: внешний вид, физическая форма, радость жизни и дружба чата. Голосуйте за чужих питомцев в «Кто милее?»\n• Забытый питомец болеет, а потом уходит навсегда 💔',
      reply_markup: openButton(msg.chat.id),
    });
  }
}

/** Verify via Telegram that the user is in the group and the bot is there too. */
export async function verifyMembership(game, chatId, user) {
  if (!config.botToken) return config.dev;
  try {
    const m = await tg('getChatMember', { chat_id: chatId, user_id: user.id });
    if (!['creator', 'administrator', 'member', 'restricted'].includes(m.status)) return false;
    if (!game.getChat(chatId)) {
      const chat = await tg('getChat', { chat_id: chatId });
      game.upsertChat(chatId, chat.title);
    }
    return true;
  } catch {
    return false;
  }
}
