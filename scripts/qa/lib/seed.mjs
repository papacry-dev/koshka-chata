// Ready-made homes for scenarios that start later in a cat's life: through the game's API as DEV players,
// and a direct write to the QA server's own base where the API has no way (health, sleep, coins, breed).
import { DatabaseSync } from 'node:sqlite';

/** The QA server's base (its own file in the run's temp folder; never the real one). */
export function base(server) {
  const db = new DatabaseSync(server.dbPath);
  db.exec('PRAGMA busy_timeout = 5000');
  return db;
}

/** Run SQL on the QA base: sql(server, 'UPDATE pets SET health = ? WHERE chat_id = ?', 40, chat). */
export function sql(server, query, ...params) {
  const db = base(server);
  try { return /^\s*select/i.test(query) ? db.prepare(query).all(...params) : db.prepare(query).run(...params); } finally { db.close(); }
}

/** A home with an adopted cat: `a` opens the box, `b` caresses it. gender 'm' | 'f'; days: how old. Returns the state for `a`. */
export async function adopt(t, chat, { a = [201, 'Мурка'], b = [202, 'Барсик'], gender = 'f', name, days = 0 } = {}) {
  const A = t.api(...a), B = t.api(...b);
  await A(`/api/state?chat=${chat}`);
  await B(`/api/state?chat=${chat}`);
  await A('/api/create', { chat, random: true, gender, name });
  await B('/api/warm', { chat });
  if (days) await A('/api/dev/advance', { chat, days });
  return A(`/api/state?chat=${chat}`);
}

/** Coins for the home's cat (the DEV button gives 300 a press). */
export async function coins(t, chat, uid, n) {
  sql(t.server, 'UPDATE pets SET coins = ? WHERE chat_id = ? AND status != \'gone\'', n, chat);
  return t.api(uid)(`/api/state?chat=${chat}`);
}

/** What the bot would have written into the chat (DEV log), newest first. */
export async function botLog(t, chat, uid) {
  return (await t.api(uid)(`/api/dev/log?chat=${chat}`)).log.map((l) => l.text);
}
