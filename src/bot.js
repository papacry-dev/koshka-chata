import { config, localHour } from './config.js';
import { tg, appLink, newPairLink, setBotUsername, getBotUsername } from './telegram.js';
import { STAGES, BRANCHES, TRAITS, breedInfo, g } from '../public/shared.js';
import { GameError, isPairId } from './util.js';
import { log } from './log.js';
import { handleFeedbackUpdate } from './feedback.js';
import { handleWishChat } from './wishes.js';
import { isAdmin } from './admin.js';
import { statsLink } from './stats.js';
import { sceneSVG, petView } from './scene.js';
import { renderPNG } from './picture.js';
import { stickerSVG } from './scene.js';
import { renderSticker } from './picture.js';

const isGroup = (chat) => chat.type === 'group' || chat.type === 'supergroup';
/** The toast after a «мяу» button: a sticker has no caption, so the cat's words come here (Telegram allows 200 chars). */
const tapped = (r) => `${r.said}\n\n${r.toast}`.slice(0, 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// linkTab: the tab `link` opens the home on (the play «мяу»: 'games')
function markup(chatId, { button, buttons, link, linkChat, linkTab } = {}) {
  const rows = [];
  if (buttons?.length) rows.push(buttons.map((b) => ({ text: b.text, callback_data: b.data })));
  if (button) rows.push([{ text: `🐾 ${button}`, url: appLink(linkChat ?? chatId) }]);
  if (link) rows.push([{ text: link, url: appLink(linkChat ?? chatId, linkTab) }]); // a whole line of its own, e.g. under a sticker
  return rows.length ? { inline_keyboard: rows } : undefined;
}

const CAPTION_MAX = 1024; // https://core.telegram.org/bots/api#sendphoto

/** Telegram said no (not 429 / migration): worth trying the plainer way. A network error is not: it may have been delivered. */
const refused = (e) => e.code && e.code !== 429 && !e.parameters?.migrate_to_chat_id;

function upload(params, png, file = 'photo') {
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) form.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  if (file === 'sticker') form.set(file, new Blob([png], { type: 'image/webp' }), 'cat.webp');
  else form.set(file, new Blob([png], { type: 'image/png' }), 'cat.png');
  return form;
}

/**
 * A quiet «мяу»: a sticker of the cat with its buttons, no caption. Without a sticker (no pictures on the server,
 * stickers refused in the group) it is one line of text with the same buttons. Returns { message, sticker }.
 */
export async function sendSticker(api, webp, { text, ...params }) {
  if (webp) {
    try {
      return { message: await api('sendSticker', upload(params, webp, 'sticker')), sticker: true };
    } catch (e) {
      if (!refused(e)) throw e;
    }
  }
  return { message: await api('sendMessage', { ...params, text }), sticker: false };
}

/** A new message: picture with a caption, or plain text if there is no picture, it's too long or photos are refused. */
export async function sendCard(api, png, { text, ...params }) {
  if (png && text.length <= CAPTION_MAX) {
    try {
      return { message: await api('sendPhoto', upload({ ...params, caption: text }, png)), photo: true };
    } catch (e) {
      if (!refused(e)) throw e; // no photo rights in the group etc. — the text below says whether the chat is gone
    }
  }
  return { message: await api('sendMessage', { ...params, text }), photo: false };
}

/** Edit an earlier message. A photo gets a new picture and caption, an old text message stays text. */
export async function editCard(api, png, { text, photo, ...params }) {
  const unchanged = (e) => { if (!/not modified/.test(e.message)) throw e; };
  if (!photo) return api('editMessageText', { ...params, text }).catch(unchanged);
  const caption = text.length > CAPTION_MAX ? `${text.slice(0, CAPTION_MAX - 1)}…` : text;
  if (png) {
    try {
      return await api('editMessageMedia', upload({ ...params, media: { type: 'photo', media: 'attach://picture', caption } }, png, 'picture'));
    } catch (e) {
      if (/not modified/.test(e.message)) return;
      if (!refused(e)) throw e;
    }
  }
  return api('editMessageCaption', { ...params, caption }).catch(unchanged);
}

function drawScene(pet, moment) {
  try {
    return sceneSVG(pet, moment);
  } catch (e) {
    console.error('scene', e);
    return null;
  }
}

function drawSticker(pet, moment) {
  try {
    return stickerSVG(pet, moment);
  } catch (e) {
    console.error('sticker', e);
    return null;
  }
}

/** For replies sent past the queue: no picture rather than no message. */
async function picture(pet, moment) {
  const svg = drawScene(pet, moment);
  return svg && renderPNG(svg);
}

/**
 * Outgoing Telegram traffic for the game: one rate-limited queue for sends, edits and reactions.
 * Returns { notify, edit, react, remove } for the Game.
 */
export function createIO(getGame, { api = tg, render = renderPNG, sticker = renderSticker, wait = sleep } = {}) {
  const queue = [];
  let running = false;
  const pngOf = async (job) => {
    if (job.svg && job.png === undefined) job.png = await render(job.svg).catch(() => null); // kept for a 429 retry
    return job.png;
  };
  async function run(job) {
    const { kind, chatId } = job;
    if (!job.opts?.stickerButton) await pngOf(job); // an event's sticker needs the picture only if the sticker is refused
    if (job.stickerSvg && job.webp === undefined) job.webp = await sticker(job.stickerSvg).catch(() => null);
    if (kind === 'send' && job.opts.stickerButton) {
      // An event (growth, a gift, illness, a move) as a «мяу»: one message, the cat's sticker with one button that says
      // what happened and opens the game. No sticker (no pictures, stickers refused): the usual card with all the words.
      let message = null;
      if (job.webp && !job.stickerRefused) {
        const reply_markup = markup(chatId, { link: job.opts.stickerButton, linkChat: job.opts.linkChat });
        message = await api('sendSticker', upload({ chat_id: chatId, reply_markup }, job.webp, 'sticker'))
          .catch((e) => { if (!refused(e)) throw e; job.stickerRefused = true; return null; }); // a 429 retries the sticker
      }
      if (message) job.opts.onSent?.(message.message_id, chatId, false, true);
      else {
        const card = await sendCard(api, await pngOf(job), { chat_id: chatId, text: job.text, reply_markup: markup(chatId, job.opts) });
        job.opts.onSent?.(card.message.message_id, chatId, card.photo);
      }
    } else if (kind === 'send' && job.opts.sticker) {
      const { message, sticker: isSticker } = await sendSticker(api, job.webp, {
        chat_id: chatId, text: job.text, reply_markup: markup(chatId, job.opts),
        reply_parameters: job.opts.replyTo ? { message_id: job.opts.replyTo, allow_sending_without_reply: true } : undefined,
      });
      job.opts.onSent?.(message.message_id, chatId, false, isSticker);
    } else if (kind === 'edit' && job.opts.sticker) {
      // a sticker has no caption: only its buttons change
      await api('editMessageReplyMarkup', { chat_id: chatId, message_id: job.messageId, reply_markup: markup(chatId, job.opts) ?? { inline_keyboard: [] } })
        .catch((e) => { if (!/not modified/.test(e.message)) throw e; });
    } else if (kind === 'send') {
      const { message, photo } = await sendCard(api, job.png, {
        chat_id: chatId, text: job.text, reply_markup: markup(chatId, job.opts),
        reply_parameters: job.opts.replyTo ? { message_id: job.opts.replyTo, allow_sending_without_reply: true } : undefined,
      });
      job.opts.onSent?.(message.message_id, chatId, photo);
    } else if (kind === 'edit') {
      await editCard(api, job.png, { chat_id: chatId, message_id: job.messageId, text: job.text, photo: job.opts.photo, reply_markup: markup(chatId, job.opts) });
    } else if (kind === 'remove') {
      // Already gone: nothing to clean. Any other refusal is said in the log («tg remove failed …» below), a 429 waits and
      // tries again: until 31.12 every refusal was swallowed, and a post the chat still saw was forgotten without a word.
      // quiet: someone else's message (a /cat, a card sent via the bot) that only an admin bot may delete.
      await api('deleteMessage', { chat_id: chatId, message_id: job.messageId }).catch((e) => {
        if (/message to delete not found/i.test(e.message)) return;
        if (job.opts.quiet && /can't be deleted|not enough rights|CHAT_ADMIN_REQUIRED/i.test(e.message)) return;
        // the group became a supergroup: the old ids there are other people's messages, never retried in the new chat
        if (e.parameters?.migrate_to_chat_id) return;
        throw e;
      });
    } else if (kind === 'react') {
      await api('setMessageReaction', { chat_id: chatId, message_id: job.messageId, reaction: [{ type: 'emoji', emoji: job.emoji }] }).catch(() => {});
    }
  }
  async function pump() {
    if (running) return;
    running = true;
    while (queue.length) {
      const job = queue.shift();
      try {
        await run(job);
      } catch (e) {
        if (e.code === 403 || /chat not found|kicked|not a member/i.test(e.message)) getGame().setBotActive(job.chatId, false);
        else if (e.code === 429) { queue.unshift(job); await wait((e.parameters?.retry_after || 3) * 1000); }
        else if (e.parameters?.migrate_to_chat_id) {
          getGame().migrateChat(job.chatId, e.parameters.migrate_to_chat_id);
          queue.unshift({ ...job, chatId: e.parameters.migrate_to_chat_id });
        } else console.error(`tg ${job.kind} failed`, job.chatId, e.message);
      }
      await wait(60);
    }
    running = false;
  }
  const push = (job) => {
    if (!config.botToken) {
      if (job.kind !== 'react') console.log(`[${job.kind} ${job.chatId}]${job.opts?.sticker || job.opts?.stickerButton ? ' (стикер)' : ''} ${(job.text || '').replace(/\n/g, ' | ')}${job.opts?.buttons ? ` [${job.opts.buttons.map((b) => b.text).join(', ')}]` : ''}${job.opts?.link ? ` [${job.opts.link}]` : ''}${job.opts?.stickerButton ? ` [${job.opts.stickerButton}]` : ''}`);
      if (job.kind === 'send') job.opts.onSent?.(Math.floor(Math.random() * 1e6), job.chatId, false, !!(job.opts.sticker || job.opts.stickerButton));
      return;
    }
    // the picture is drawn now, from the cat as it is at this moment; rendering waits for the queue. plain: text only
    if (job.kind === 'send' && job.opts.sticker) job.stickerSvg = drawSticker(job.opts.pet ?? null, job.opts.moment);
    else if (!job.opts?.plain && (job.kind === 'send' || (job.opts?.photo && !job.opts.sticker))) job.svg = drawScene(job.opts.pet ?? null, job.opts.moment);
    if (job.kind === 'send' && job.opts.stickerButton) job.stickerSvg = drawSticker(job.opts.pet ?? null, job.opts.moment); // the card stays for a refusal
    queue.push(job);
    pump();
  };
  return {
    notify: (chatId, text, opts = {}) => push({ kind: 'send', chatId, text, opts }),
    edit: (chatId, messageId, text, opts = {}) => push({ kind: 'edit', chatId, messageId, text, opts }),
    react: (chatId, messageId, emoji) => push({ kind: 'react', chatId, messageId, emoji }),
    remove: (chatId, messageId, opts = {}) => push({ kind: 'remove', chatId, messageId, opts }),
  };
}

export async function startBot(game) {
  if (!config.botToken) { console.log('BOT_TOKEN не задан — бот выключен (режим разработки)'); return; }
  const me = await tg('getMe');
  setBotUsername(me.username);
  console.log(`Бот @${me.username} запущен`);

  await tg('setMyCommands', { commands: [
    { command: 'cat', description: 'Кошка чата' },
    { command: 'top', description: 'Турнир чатов недели' },
    { command: 'help', description: 'Как играть' },
    { command: 'feedback', description: 'Сказать, как вам кошка' },
    { command: 'paysupport', description: 'Помощь с оплатой' },
  ] }).catch((e) => console.error(e.message));
  if (config.publicUrl) {
    await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Кошка', web_app: { url: config.stableUrl || config.publicUrl } } })
      .catch((e) => console.error(e.message));
  }

  const tick = () => { try { game.tick(); } catch (e) { console.error('tick', e); } };
  setInterval(tick, 60e3);
  setTimeout(tick, 5e3);

  let offset = 0;
  for (;;) {
    try {
      const updates = await tg('getUpdates', { offset, timeout: 30, allowed_updates: ['message', 'my_chat_member', 'callback_query', 'pre_checkout_query'] });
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

const openButton = (chatId, text = '🐾 Открыть кошку') => ({ inline_keyboard: [[{ text, url: appLink(chatId) }]] });

const HELP = `📖 Как играть

🐈 У вашего чата общая кошка. Когда ей что-то нужно, она пишет сюда «мяу» — жмите кнопку и откликайтесь! Иногда нужно трое желающих. Если никто не придёт — обидится и может нашкодить.
🍗 Сухой корм, бумажный шарик и лоток у кошки есть с самого начала. Деликатесы, игрушки и мебель — за монетки 🪙 или звёзды ⭐: чем реже вещь, тем дороже.
😴 Кошка сама решает, когда спать. Спящую не кормят и не тискают.
💬 Напишите в чат «кис-кис» — прибежит. «Мяу» — может ответить.
🎮 Кошка зовёт играть — сыграйте с ней в любую мини-игру, кнопка откроет игры. Мини-игры дают монеты и очки чату в недельном турнире (считаются 5 лучших игроков чата).
🏆 Раз в месяц — кошачья выставка: красота, грация, радость жизни и любовь чата.
💔 Забытая кошка болеет, а потом уходит к соседке.

Чтобы кошка слышала «кис-кис», боту нужен доступ к сообщениям (privacy mode off в @BotFather).`;

/** The private-chat answer to a Stars payment; `r` is what completePurchase returned (its `gender` is the pet's). */
export function paidText(r) {
  if (r?.review) return '⭐ Оплата пришла, но подарок выдать не получилось (у чата сменилась кошка или заказ не совпал). Напишите /paysupport — вернём звёзды.';
  return g(r?.gender, '⭐ Спасибо! Подарок уже у {кота|кошки} 😻');
}

async function handleUpdate(game, u) {
  if (await handleFeedbackUpdate(game, u)) return;
  if (await handleWishChat(game, u)) return; // «🎤 Голосом» from the game: a voice or a picture for the author
  if (u.pre_checkout_query) {
    const q = u.pre_checkout_query;
    const err = game.checkPurchase(q.invoice_payload, q.from.id, q.total_amount);
    await tg('answerPreCheckoutQuery', err ? { pre_checkout_query_id: q.id, ok: false, error_message: err } : { pre_checkout_query_id: q.id, ok: true });
    return;
  }

  if (u.callback_query) {
    const q = u.callback_query;
    const chat = q.message?.chat;
    const m = /^w:(\d+)$/.exec(q.data || '');
    let text = '';
    const want = m && game.db.prepare('SELECT chat_id FROM wants WHERE id = ?').get(Number(m[1]));
    try {
      if (want && isPairId(want.chat_id)) {
        // «котёнок на двоих»: the button lives in a private chat — check the person belongs to the pair
        if (!game.isMember(want.chat_id, q.from.id)) throw new GameError('Это не твой котёнок 🙂');
        text = tapped(game.respondWant(want.chat_id, q.from.id, Number(m[1])));
      } else if (want && chat && isGroup(chat) && chat.id === want.chat_id) {
        game.upsertChat(chat.id, chat.title);
        game.touchMember(chat.id, q.from);
        text = tapped(game.respondWant(chat.id, q.from.id, Number(m[1])));
      } else if (m) text = 'Уже не актуально';
    } catch (e) { text = e instanceof GameError ? e.message : 'Ошибка'; if (!(e instanceof GameError)) console.error(e); }
    await tg('answerCallbackQuery', { callback_query_id: q.id, text }).catch(() => {});
    return;
  }

  if (u.my_chat_member) {
    const { chat, new_chat_member: m } = u.my_chat_member;
    if (!isGroup(chat)) return;
    if (['member', 'administrator'].includes(m.status)) {
      const existed = game.getChat(chat.id);
      game.upsertChat(chat.id, chat.title);
      if (!existed) {
        const { message, photo } = await sendCard(tg, await picture(null, { kind: 'box', hour: localHour() }), {
          chat_id: chat.id,
          text: '🐾 В ваш чат забрёл бездомный котёнок… Сидит, дрожит и тихонько мяукает 🥺\n\nПриютите его всем чатом! Загляните в коробку — посмотрим, кто там прячется. А потом приласкайте вместе — тогда он решится остаться. А дальше растите кошку всем чатом:\n🐾 она будет писать сюда «мяу», когда ей что-то нужно — откликайтесь\n🍗 кормите, играйте, убирайте лоток — у каждого свой лимит в день\n🏆 соревнуйтесь с другими чатами и побеждайте на кошачьей выставке\n\nЕсли кошку забросить — она уйдёт. Заботьтесь вместе!',
          reply_markup: openButton(chat.id, '📦 Заглянуть в коробку'),
        });
        game.rememberBoxCard(chat.id, message.message_id, photo); // «🧶 Поиграть» for two hours once the box is opened, then gone
      }
    } else if (['left', 'kicked'].includes(m.status)) {
      game.setBotActive(chat.id, false);
    }
    return;
  }

  const msg = u.message;
  if (!msg) return;
  if (msg.successful_payment) {
    const sp = msg.successful_payment;
    const r = game.completePurchase(sp.invoice_payload, sp.telegram_payment_charge_id, msg.from.id, sp.total_amount);
    if (msg.chat.type === 'private') await tg('sendMessage', { chat_id: msg.chat.id, text: paidText(r) }).catch(() => {});
    return;
  }
  if (msg.migrate_to_chat_id) { game.migrateChat(msg.chat.id, msg.migrate_to_chat_id); return; }
  const text = msg.text || '';
  const cmd = /^\/(\w+)(@\w+)?/.exec(text);
  if (cmd && cmd[2] && cmd[2].slice(1).toLowerCase() !== getBotUsername().toLowerCase()) return;
  const command = cmd?.[1];

  if (command === 'paysupport' || command === 'terms') {
    const sent = await tg('sendMessage', {
      chat_id: msg.chat.id,
      text: `⭐ Покупки за Telegram Stars\n\nЗвёзды тратятся на внутриигровые предметы для кошки чата (еда, игрушки, лотки, мебель, наряды). Предмет попадает к кошке сразу после оплаты.\n\nЕсли предмет не пришёл или нужен возврат — ${config.supportContact ? `напишите ${config.supportContact}` : 'напишите разработчику игры'} и приложите дату покупки. Мы разберёмся и вернём звёзды, если что-то пошло не так.`,
    });
    if (isGroup(msg.chat)) game.rememberPost(msg.chat.id, sent?.message_id); // leaves in 3 hours like the cat's posts
    return;
  }

  if (msg.chat.type === 'private') {
    if (command === 'admin' && isAdmin(msg.from?.id) && config.publicUrl) {
      await tg('sendMessage', { chat_id: msg.chat.id, text: '🏠 Кошкин дом: кто сегодня заходил к кошкам', reply_markup: { inline_keyboard: [[{ text: 'Открыть', web_app: { url: `${config.publicUrl}/admin.html` } }]] } });
      return;
    }
    // the statistics site: here as a Mini App, in a browser by a link signed for this admin (24 hours). Anyone else: silence
    if (command === 'stats' && isAdmin(msg.from?.id) && config.publicUrl) {
      await tg('sendMessage', { chat_id: msg.chat.id, ...statsMessage(msg.from.id) });
      return;
    }
    if (command !== 'start' && command !== 'help') return; // no auto-replies to random private messages
    const payload = /^\/start\s+(\S+)/.exec(text)?.[1] || '';
    const isNew = game.subscribe(msg.from, payload);
    const hi = payload === 'sub' || isNew
      ? `🐾 Привет${msg.from.first_name ? `, ${msg.from.first_name}` : ''}! Теперь ты в списке новостей «Кошки чата»: сюда буду присылать, когда появятся новые игры, породы и вещи. Нечасто, обещаю 🙂\n\n`
      : '';
    await tg('sendMessage', {
      chat_id: msg.chat.id,
      text: `${hi}🐈 «Кошка чата» — общий котик для вашей группы.\n\n1. Отправь коробку с котёнком в групповой чат\n2. Приютите котёнка всем чатом\n3. Откликайтесь на его «мяу», кормите, играйте и соревнуйтесь с другими чатами\n\n💞 А можно без группы — котёнок на двоих: растите его вдвоём с кем-то особенным, он будет мяукать вам обоим в личку.\n\nКнопка «Кошка» внизу покажет всех твоих кошек.`,
      reply_markup: { inline_keyboard: [
        [{ text: '📦 Отправить коробку в группу', url: `https://t.me/${getBotUsername()}?startgroup=cat` }],
        [{ text: '💞 Котёнок на двоих', url: newPairLink() }],
        ...(config.publicUrl ? [[{ text: '🐈 Открыть игру', web_app: { url: config.stableUrl || config.publicUrl } }]] : []),
        [shareAppButton(getBotUsername())],
        ...(config.devChannel ? [[{ text: '📣 Канал с новостями', url: config.devChannel.startsWith('http') ? config.devChannel : `https://t.me/${config.devChannel.replace(/^@/, '')}` }]] : []),
      ] },
    });
    await pinShareCard(tg, game, msg.chat.id);
    return;
  }
  if (!isGroup(msg.chat)) return;

  game.upsertChat(msg.chat.id, msg.chat.title);
  if (msg.from && !msg.from.is_bot) game.touchMember(msg.chat.id, msg.from);
  // a card a player sent via the bot («Похвастаться», «Позвать»): it leaves with the cat's posts if the bot may delete it
  if (sentViaBot(msg, getBotUsername())) game.rememberPost(msg.chat.id, msg.message_id, { foreign: true });
  if (!command) { if (msg.from && !msg.from.is_bot) game.onChatMessage(msg.chat.id, msg); return; }

  if (command === 'start') {
    // /start@bot в группе Telegram шлёт сам, когда бота добавляют по ссылке «в группу», сразу после коробки.
    // Второе сообщение не нужно: молчим и убираем команду (получится, если бот админ).
    await tg('deleteMessage', { chat_id: msg.chat.id, message_id: msg.message_id }).catch(() => {});
    return;
  }
  if (GROUP_STATUS_COMMANDS.includes(command)) {
    const pet = game.getPet(msg.chat.id);
    let t;
    if (!pet) t = '🐾 У чата пока нет кошки. Откройте игру и приютите котёнка!';
    else if (pet.status === 'egg') t = `🥺 Котёнок «${pet.name}» прибился к чату и ждёт, что его приютят! Приласкайте его в игре.`;
    else {
      const b = BRANCHES[pet.branch];
      const tr = pet.traits.map((k) => TRAITS[k]?.emoji).join('');
      const bi = breedInfo(pet.breed);
      t = `${Date.now() < pet.sleep_until ? '😴' : '🐈'} ${pet.name} ${tr} · ${bi.title}${bi.tier === 'none' ? '' : ` (${bi.note})`} · ${STAGES[pet.stage].name}, уровень ${game.clickerView(pet, msg.chat.id, msg.from?.id ?? 0).level}${pet.branch ? ` · ${b.emoji} ${b.name}` : ''}\n🍗 ${Math.round(pet.hunger)}  😸 ${Math.round(pet.mood)}  🚽 ${Math.round(pet.clean)}  ⚡ ${Math.round(pet.energy)}  ❤️ ${Math.round(pet.health)}\n🪙 ${pet.coins} в копилке\n🎂 ${game.ageInfo(pet).days} дн · 📏 ${game.ageInfo(pet).size} см`;
      const fav = game.favorites(msg.chat.id, 1)[0];
      if (fav) t += `\n💞 Любимый человек: ${fav.name}`;
      t = g(pet.gender, t);
    }
    const png = await picture(petView(pet), { kind: pet?.status === 'alive' ? 'home' : 'box', hour: localHour() });
    const { message } = await sendCard(tg, png, { chat_id: msg.chat.id, text: t, reply_markup: openButton(msg.chat.id) });
    game.rememberPost(msg.chat.id, message.message_id); // every answer in the group leaves in 3 hours (the owner, 31.12)
    if (pet?.status !== 'alive') game.rememberBoxMessages(msg.chat.id, [msg.message_id, message.message_id]);
  } else if (command === 'top') {
    const t = game.tournament(msg.chat.id, msg.from?.id);
    const sent = await tg('sendMessage', { chat_id: msg.chat.id, text: topText(t), reply_markup: openButton(msg.chat.id, '🎮 Играть за свой чат') });
    game.rememberPost(msg.chat.id, sent?.message_id);
  } else if (command === 'help') {
    const sent = await tg('sendMessage', { chat_id: msg.chat.id, text: HELP, reply_markup: openButton(msg.chat.id) });
    game.rememberPost(msg.chat.id, sent?.message_id);
  }
}

/** A message a player sent through this bot's inline mode (Telegram 8.0 shareMessage): `via_bot` is the bot. */
export function sentViaBot(msg, botName) {
  return !!(msg?.via_bot?.is_bot && botName && msg.via_bot.username?.toLowerCase() === String(botName).toLowerCase());
}

/**
 * /top in a group: the top of its own league, groups only (pairs «на двоих» have a league of their own, see game.tournament).
 * Cats, not chat titles: other groups' names stay private.
 */
export function topText(t) {
  const lines = t.top.map((r) => `${['🥇', '🥈', '🥉'][r.rank - 1] || `${r.rank}.`} ${r.cat}${r.title ? ' (вы)' : ''} — ${r.score}`);
  let out = `🏆 Топ кошек этой недели\n\n${lines.join('\n') || 'Пока никто не играл — станьте первыми!'}`;
  if (t.mine && t.mine.rank > 10) out += `\n…\n${t.mine.rank}. Вы — ${t.mine.score}`;
  return out;
}

/** /stats in the admin's private chat: the page in Telegram, and the same page in a browser by a link of a day. */
export function statsMessage(userId, now = Date.now()) {
  const link = statsLink(userId, now);
  return {
    text: `📊 Статистика «Кошки чата»: люди, группы, уровни, покупки — за любой период.${link ? `\n\nСсылка «в браузере» работает сутки и только у тебя: никому её не пересылай.` : ''}`,
    reply_markup: { inline_keyboard: [
      [{ text: '📊 Открыть здесь', web_app: { url: `${config.publicUrl}/stats.html` } }],
      ...(link ? [[{ text: '🌐 Открыть в браузере', url: link }]] : []),
    ] },
  };
}

/** The card pinned at the top of the bot's private chat: how to bring the cat into a group or to a friend. */
export function shareCard(botName) {
  return {
    text: '📌 Как поделиться кошкой\n\n'
      + '📦 В свою группу: нажми «Отправить коробку в группу» и выбери чат. Котёнок придёт туда сам, а приютить его можно всем чатом.\n'
      + '📤 Друзьям: «Поделиться» отправит ссылку на игру в любой чат.\n'
      + '💞 Вдвоём, без группы: «Котёнок на двоих».\n\n'
      + 'Это сообщение закреплено: оно всегда будет вверху чата с ботом.',
    reply_markup: { inline_keyboard: [
      [{ text: '📦 Отправить коробку в группу', url: `https://t.me/${botName}?startgroup=cat` }],
      [shareAppButton(botName)],
      [{ text: '💞 Котёнок на двоих', url: newPairLink() }],
    ] },
  };
}

/** Sends and pins the share card once per person (a bot may pin in a private chat). Silent: no «pinned» ping. */
export async function pinShareCard(api, game, chatId) {
  const key = `share_pin:${chatId}`;
  if (game.kvGet(key)) return false;
  const message = await api('sendMessage', { chat_id: chatId, ...shareCard(getBotUsername()) });
  await api('pinChatMessage', { chat_id: chatId, message_id: message.message_id, disable_notification: true }).catch(() => {});
  game.kvSet(key, String(message.message_id));
  return true;
}

/** «Поделиться приложением»: Telegram откроет выбор чата со ссылкой на мини-приложение. */
export function shareAppButton(botName) {
  const link = `https://t.me/${botName}${config.appShortName ? `/${config.appShortName}` : ''}`;
  const text = '🐈 «Кошка чата» — общий котик для группы: кормите, играйте, растите вместе. Заходи!';
  return { text: '📤 Поделиться приложением', url: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}` };
}

/** Команды, на которые бот в группе показывает карточку кошки. /start сюда не входит: в группе бот на него молчит. */
export const GROUP_STATUS_COMMANDS = ['cat', 'pet'];

/** An admin of the group may choose how often the cat writes there (Game.setChatFreq). */
export const isAdminStatus = (status) => status === 'creator' || status === 'administrator';

/**
 * Verify via Telegram that the user is in the group and the bot is there too.
 * Returns the person's status in the group ('creator', 'administrator', 'member', 'restricted') or false.
 */
export async function verifyMembership(game, chatId, user) {
  if (!config.botToken) return config.dev;
  try {
    const m = await tg('getChatMember', { chat_id: chatId, user_id: user.id });
    if (!['creator', 'administrator', 'member', 'restricted'].includes(m.status)) { log.info('member_check', { status: m.status }); return false; }
    if (!game.getChat(chatId)) {
      const chat = await tg('getChat', { chat_id: chatId });
      game.upsertChat(chatId, chat.title);
    }
    return m.status;
  } catch (err) {
    // the group became a supergroup (an admin changed a setting): the home moves there if the bot missed the news, an old button
    // is sent on (memberOf). The cat stays where it is if the new id already has one
    const to = err.parameters?.migrate_to_chat_id;
    if (to) {
      if (game.getChat(chatId) && !game.getPet(to)) game.migrateChat(chatId, to); else game.noteMove(chatId, to);
      log.info('member_check', { moved: true });
      return false;
    }
    // why a home did not open: «chat not found», «bot is not a member»
    const known = game.isMember(chatId, user.id);
    log.warn('member_check', { err: err.message, supergroup: String(chatId).startsWith('-100'), known });
    // Telegram did not answer (no network, too many requests, its own trouble), or could not look the person up in this chat
    // (PARTICIPANT_ID_INVALID and the like: its server does not know them at the moment; someone who left comes as status
    // «left», above): someone the game knows in this home is let in, not told «Ты не участник» (1.01: a player's two cats
    // both «не открывается» with PARTICIPANT_ID_INVALID)
    const unknown = /PARTICIPANT_ID_INVALID|USER_ID_INVALID|user not found/i.test(err.message);
    if (!err.code || err.code === 429 || err.code >= 500 || unknown) return known ? 'member' : false;
    return false;
  }
}

/** verifyMembership for a home opened by id: an id known to have moved is asked under its new one, and so is an old id Telegram
 *  says moved. Returns { chatId, status }: the id the home lives under, the status or false. */
export async function memberOf(game, chatId, user) {
  let id = game.movedTo(chatId) ?? chatId;
  let status = await verifyMembership(game, id, user);
  const to = !status && game.movedTo(id);
  if (to) { id = to; status = await verifyMembership(game, id, user); }
  return { chatId: id, status };
}

/** Is the person an admin of the group right now? Asks Telegram every time. DEV without a bot: everyone is. */
export async function checkGroupAdmin(chatId, userId, api = config.botToken ? tg : null) {
  if (!api) return config.dev;
  if (isPairId(chatId)) return false; // a pair is ours, not Telegram's: it has no admins
  try {
    return isAdminStatus((await api('getChatMember', { chat_id: chatId, user_id: userId })).status);
  } catch (err) {
    log.warn('admin_check', { err: err.message });
    return false;
  }
}
