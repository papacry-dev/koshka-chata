import crypto from 'node:crypto';
import { config } from './config.js';

export async function tg(method, params = {}) {
  const res = await fetch(`https://api.telegram.org/bot${config.botToken}/${method}`, {
    method: 'POST',
    // FormData (file upload) sets its own multipart content-type
    headers: params instanceof FormData ? undefined : { 'content-type': 'application/json' },
    body: params instanceof FormData ? params : JSON.stringify(params),
    signal: AbortSignal.timeout(method === 'getUpdates' ? 40e3 : params instanceof FormData ? 30e3 : 15e3),
  });
  const data = await res.json();
  if (!data.ok) {
    const err = new Error(`${method}: ${data.description}`);
    err.code = data.error_code;
    err.parameters = data.parameters;
    throw err;
  }
  return data.result;
}

/**
 * Validate Telegram Mini App initData (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app).
 * Returns parsed { user, start_param, ... } or null.
 */
export function validateInitData(initData, botToken = config.botToken, maxAgeSec = 24 * 3600) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  params.delete('hash');
  const checkString = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = crypto.createHmac('sha256', secret).update(checkString).digest('hex');
  if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) return null;
  const authDate = Number(params.get('auth_date'));
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) return null;
  const out = {};
  for (const [k, v] of params.entries()) {
    try { out[k] = ['user', 'chat', 'receiver'].includes(k) ? JSON.parse(v) : v; } catch { return null; }
  }
  return out;
}

/** The words for a login Telegram signed that is only too old (staleInitData). */
export const STALE_LOGIN = 'Игра открыта больше суток. Закрой её и открой снова 🐾';
/** A good login, only older than a day: the Mini App stayed open that long (Telegram Desktop keeps it). It is refused like
 *  any other, but a reload keeps the same old one, so the player is told to open the game again (the 401 of server.js). */
export const staleInitData = (initData, botToken = config.botToken, maxAgeSec = 24 * 3600) =>
  !validateInitData(initData, botToken, maxAgeSec) && !!validateInitData(initData, botToken, Infinity)?.user;

// start_param <-> chat id. Group ids are negative; start_param allows only [A-Za-z0-9_-].
// A tab may follow the id: «g100500-games» opens the home on «Игры» (the play «мяу»; the app reads it, tabOfStart).
export const encodeChat = (chatId, tab = '') => `g${-chatId}${tab ? `-${tab}` : ''}`;
export function decodeChat(param) {
  const m = /^g(\d{1,20})(?:-[a-z]{1,12})?$/.exec(param || '');
  return m ? -Number(m[1]) : null;
}

let botUsername = '';
export function setBotUsername(u) { botUsername = u; }
export function getBotUsername() { return botUsername; }

export function inviteLink(code) {
  return config.appShortName ? `https://t.me/${botUsername}/${config.appShortName}?startapp=p${code}` : `https://t.me/${botUsername}?startapp=p${code}`;
}

/** Opens the Mini App straight into «котёнок на двоих» (stable t.me link — survives tunnel URL changes). */
export function newPairLink() {
  return config.appShortName ? `https://t.me/${botUsername}/${config.appShortName}?startapp=newpair` : `https://t.me/${botUsername}?startapp=newpair`;
}

/** The game at this home (`tab`: a tab of it, e.g. 'games'); no home: one's own cats. */
export function appLink(chatId, tab = '') {
  const p = chatId ? `?startapp=${encodeChat(chatId, tab)}` : '';
  return config.appShortName ? `https://t.me/${botUsername}/${config.appShortName}${p}` : `https://t.me/${botUsername}${p ? p : '?startapp'}`;
}

/** The button under the box a player sends («Позвать»): a group's opens its home. A pair's goes through the invite:
 * the half who has not come yet gets «Открыть коробку», and one already in the pair lands at home (`invitePreview().mine`).
 * The home itself would show the half «Это чужой котёнок на двоих». */
export function boxLink(chatId, invite) {
  return invite ? inviteLink(invite) : appLink(chatId);
}
