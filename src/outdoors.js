// Улица: куда кошка ходит гулять. Сейчас — встроенный список деревьев; позже — настоящие деревья
// из игры «Тут Дарахт» (махалли, кишлаки, города). Контракт интеграции — docs/darakht-integration.md.
//
// Три точки стыковки, все выключены, пока не заданы переменные окружения:
//   DARAKHT_SPOTS_URL  — откуда брать деревья (GET → JSON-массив мест, см. normalizeSpot)
//   DARAKHT_WEBHOOK    — куда сообщать «кошка вышла / вернулась» (POST JSON, подпись HMAC в X-Signature)
//   DARAKHT_KEY        — ключ для чтения GET /api/outdoors (кто сейчас гуляет и как выглядит)
import crypto from 'node:crypto';
import { pick } from './util.js';

const env = (k) => (process.env[k] || '').trim();

/** Деревья по умолчанию — пока «Тут Дарахт» не подключён. */
export const LOCAL_SPOTS = [
  { id: 'local:tut', species: 'Тутовник', name: 'старый тутовник у арыка' },
  { id: 'local:chinor', species: 'Чинара', name: 'большая чинара на площади' },
  { id: 'local:uryuk', species: 'Урюк', name: 'урюк во дворе махалли' },
  { id: 'local:yongok', species: 'Грецкий орех', name: 'грецкий орех у чайханы' },
  { id: 'local:anor', species: 'Гранат', name: 'гранатовое дерево у калитки' },
  { id: 'local:archa', species: 'Арча', name: 'арча на склоне за домом' },
  { id: 'local:terak', species: 'Тополь', name: 'ряд тополей вдоль дороги' },
  { id: 'local:olcha', species: 'Вишня', name: 'вишня в соседском саду' },
  { id: 'local:behi', species: 'Айва', name: 'айва у старого забора' },
  { id: 'local:qayragach', species: 'Карагач', name: 'карагач у школы' },
].map((s) => ({ ...s, source: 'local' }));

/** Любой источник деревьев приводится к одному виду. */
export function normalizeSpot(x) {
  if (!x || !x.id) return null;
  return {
    id: String(x.id).slice(0, 80),
    species: String(x.species || x.type || 'Дерево').slice(0, 60),
    name: String(x.name || x.title || x.species || 'дерево').slice(0, 120),
    place: x.place || x.mahalla || x.city ? String(x.place || x.mahalla || x.city).slice(0, 80) : undefined,
    lat: x.lat != null && Number.isFinite(+x.lat) ? +x.lat : undefined,
    lon: Number.isFinite(+(x.lon ?? x.lng)) && (x.lon ?? x.lng) != null ? +(x.lon ?? x.lng) : undefined,
    url: typeof x.url === 'string' && /^https:\/\//.test(x.url) ? x.url : undefined,
    source: 'darakht',
  };
}

let remote = { spots: [], at: 0 };

/** Подтягивает деревья из «Тут Дарахт» (раз в час; при ошибке остаются прежние или встроенные). */
export async function refreshSpots(now = Date.now()) {
  const url = env('DARAKHT_SPOTS_URL');
  if (!url || now - remote.at < 3600e3) return;
  remote.at = now;
  try {
    const r = await fetch(url, { headers: env('DARAKHT_KEY') ? { authorization: `Bearer ${env('DARAKHT_KEY')}` } : {}, signal: AbortSignal.timeout(10e3) });
    const list = (await r.json()).map(normalizeSpot).filter(Boolean);
    if (list.length) remote.spots = list;
  } catch (e) {
    console.warn('darakht spots:', e.message);
  }
}

export function pickSpot(rnd = Math.random) {
  return pick(remote.spots.length ? remote.spots : LOCAL_SPOTS, rnd);
}

/** Сообщает «Тут Дарахт», что кошка вышла или вернулась. Не ждёт ответа и не роняет игру. */
export function emitOutdoorEvent(event, payload) {
  const url = env('DARAKHT_WEBHOOK');
  if (!url) return;
  const body = JSON.stringify({ event, at: Date.now(), ...payload });
  const headers = { 'content-type': 'application/json' };
  if (env('DARAKHT_SECRET')) headers['x-signature'] = crypto.createHmac('sha256', env('DARAKHT_SECRET')).update(body).digest('hex');
  fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(10e3) }).catch((e) => console.warn('darakht webhook:', e.message));
}

/** Публичный вид кошки для другой игры: без чатов и имён людей. */
export function publicCat(pet) {
  return {
    id: `cat-${pet.id}`, name: pet.name, gender: pet.gender, breed: pet.breed || null,
    stage: pet.stage, look: pet.look, svg: `/api/outdoors/cat/${pet.id}.svg`,
  };
}

export const outdoorsEnabled = () => Boolean(env('DARAKHT_KEY'));
export const outdoorsKeyOk = (header) => {
  const k = env('DARAKHT_KEY');
  const got = String(header || '').replace(/^Bearer\s+/i, '');
  return Boolean(k) && got.length === k.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(k));
};
