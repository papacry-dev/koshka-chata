// Аватарка человека для портрета в галерее: маленькое фото профиля через Bot API.
// Токен бота остаётся на сервере: клиент получает картинку как data:-адрес, не ссылку на файл Telegram.
import { config } from './config.js';
import { tg } from './telegram.js';

const TTL = 6 * 3600e3;
const MISS_TTL = 30 * 60e3;
const MAX_ENTRIES = 500;
const MAX_BYTES = 150e3;
const cache = new Map(); // user_id -> { src, at }

/** @returns {Promise<string|null>} data:image/jpeg;base64,… or null when the person has no photo (or hides it) */
export async function avatar(userId, api = tg, download = fetchFile) {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < (hit.src ? TTL : MISS_TTL)) return hit.src;
  let src = null;
  if (config.botToken || api !== tg) {
    try {
      const sizes = (await api('getUserProfilePhotos', { user_id: userId, limit: 1 })).photos?.[0];
      const size = sizes && (sizes.find((s) => s.width >= 160) || sizes.at(-1));
      if (size) {
        const file = await api('getFile', { file_id: size.file_id });
        const buf = file?.file_path ? await download(file.file_path) : null;
        if (buf && buf.length <= MAX_BYTES) src = `data:image/jpeg;base64,${buf.toString('base64')}`;
      }
    } catch (e) {
      console.error('avatar', e.message);
    }
  }
  cache.delete(userId);
  cache.set(userId, { src, at: Date.now() });
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
  return src;
}

async function fetchFile(path) {
  const res = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${path}`, { signal: AbortSignal.timeout(10e3) });
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}
