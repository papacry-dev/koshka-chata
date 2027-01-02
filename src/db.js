import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { PAIR_BASE } from './util.js';
import { CARE_KINDS, CARE_PURRS, REWARDED_GAMES_PER_DAY } from '../public/shared.js';
import { fromOldWardrobe } from './wardrobe-v3.js';

export function openDb(file = config.dbPath) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS chats (
      chat_id INTEGER PRIMARY KEY,
      title TEXT NOT NULL DEFAULT 'Чат',
      created_at INTEGER NOT NULL,
      bot_active INTEGER NOT NULL DEFAULT 1,
      last_hungry_alert INTEGER NOT NULL DEFAULT 0,
      last_report_day TEXT NOT NULL DEFAULT '',
      last_overtake_alert INTEGER NOT NULL DEFAULT 0,
      chatter_hour INTEGER NOT NULL DEFAULT 0,
      chatter_bonus REAL NOT NULL DEFAULT 0,
      last_kis INTEGER NOT NULL DEFAULT 0,
      last_meow INTEGER NOT NULL DEFAULT 0,
      last_react INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS members (
      chat_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      username TEXT,
      last_seen INTEGER NOT NULL,
      affinity REAL NOT NULL DEFAULT 0,       -- как сильно кошка любит этого человека
      PRIMARY KEY (chat_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS pets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'egg',      -- egg (бездомный котёнок, ещё не приютили) | alive | gone
      name TEXT NOT NULL,
      look TEXT NOT NULL,                       -- JSON appearance
      created_by INTEGER,
      created_at INTEGER NOT NULL,
      hatched_at INTEGER,
      gone_at INTEGER,
      updated_at INTEGER NOT NULL,              -- last time decay was applied
      hunger REAL NOT NULL DEFAULT 80,
      mood REAL NOT NULL DEFAULT 80,
      clean REAL NOT NULL DEFAULT 80,           -- чистота лотка
      energy REAL NOT NULL DEFAULT 80,
      health REAL NOT NULL DEFAULT 100,
      sleep_until INTEGER NOT NULL DEFAULT 0,
      xp INTEGER NOT NULL DEFAULT 0,
      stage INTEGER NOT NULL DEFAULT 0,         -- 0 egg,1 baby,2 teen,3 adult,4 legend
      branch TEXT NOT NULL DEFAULT '',
      strength REAL NOT NULL DEFAULT 5,
      agility REAL NOT NULL DEFAULT 5,
      coins INTEGER NOT NULL DEFAULT 50,
      counters TEXT NOT NULL DEFAULT '{}',      -- JSON: sweet, sport, wash, neglect
      items TEXT NOT NULL DEFAULT '[]',         -- owned permanent items (wear, home, tray)
      inv TEXT NOT NULL DEFAULT '{}',           -- food id -> count
      toys TEXT NOT NULL DEFAULT '{}',          -- toy id -> uses left (-1 = forever)
      boosts TEXT NOT NULL DEFAULT '{}',        -- boost id -> expires at (feast, silica)
      traits TEXT NOT NULL DEFAULT '[]',        -- character traits
      offended_until INTEGER NOT NULL DEFAULT 0,
      next_want_at INTEGER NOT NULL DEFAULT 0,
      last_mischief INTEGER NOT NULL DEFAULT 0,
      last_gift INTEGER NOT NULL DEFAULT 0,
      last_nap_post INTEGER NOT NULL DEFAULT 0,
      last_moved_at INTEGER NOT NULL DEFAULT 0,
      gender TEXT NOT NULL DEFAULT 'f',          -- f кошка | m кот
      breed TEXT NOT NULL DEFAULT '',            -- '' без породы | 'mix:<id>' метис | '<id>' порода
      equipped TEXT NOT NULL DEFAULT '{}',      -- slot -> item id
      medals TEXT NOT NULL DEFAULT '[]',        -- [{type, label, period}]
      stat_month TEXT NOT NULL DEFAULT '',
      mood_sum REAL NOT NULL DEFAULT 0,
      clean_sum REAL NOT NULL DEFAULT 0,
      stat_hours REAL NOT NULL DEFAULT 0,
      prev_stats TEXT NOT NULL DEFAULT '{}',    -- {month, mood, clean} of the previous month
      alerted_sick INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS pets_chat ON pets(chat_id, status);

    CREATE TABLE IF NOT EXISTS actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_id INTEGER NOT NULL,
      chat_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      detail TEXT,
      day TEXT NOT NULL,
      month TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS actions_user_day ON actions(chat_id, user_id, day, kind);
    CREATE INDEX IF NOT EXISTS actions_chat ON actions(chat_id, created_at);

    CREATE TABLE IF NOT EXISTS game_sessions (
      sid TEXT PRIMARY KEY,
      chat_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      game TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      finished INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS game_scores (
      week TEXT NOT NULL,
      chat_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      game TEXT NOT NULL,
      best INTEGER NOT NULL,
      plays INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (week, chat_id, user_id, game)
    );
    CREATE INDEX IF NOT EXISTS game_scores_chat ON game_scores(chat_id, game); -- the group's records of all time (gameRecords)

    CREATE TABLE IF NOT EXISTS week_results (
      week TEXT NOT NULL,
      chat_id INTEGER NOT NULL,
      rank INTEGER NOT NULL,
      score INTEGER NOT NULL,
      PRIMARY KEY (week, chat_id)
    );

    CREATE TABLE IF NOT EXISTS fair_entries (
      month TEXT NOT NULL,
      chat_id INTEGER NOT NULL,
      pet_id INTEGER NOT NULL,
      elo REAL NOT NULL DEFAULT 1000,
      votes INTEGER NOT NULL DEFAULT 0,
      registered_at INTEGER NOT NULL,
      PRIMARY KEY (month, chat_id)
    );

    CREATE TABLE IF NOT EXISTS fair_votes (
      month TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      a INTEGER NOT NULL,
      b INTEGER NOT NULL,
      winner INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS fair_votes_user ON fair_votes(user_id, day);

    CREATE TABLE IF NOT EXISTS fair_results (
      month TEXT NOT NULL,
      chat_id INTEGER NOT NULL,
      pet_id INTEGER NOT NULL,
      pet_name TEXT NOT NULL,
      look TEXT NOT NULL,
      beauty REAL, fitness REAL, joy REAL, friendship REAL, total REAL,
      rank INTEGER NOT NULL,
      awards TEXT NOT NULL DEFAULT '[]',
      PRIMARY KEY (month, chat_id)
    );

    -- «Мяу!» в чате: желание кошки, на которое кто-то должен откликнуться
    CREATE TABLE IF NOT EXISTS wants (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      chat_id INTEGER NOT NULL,
      pet_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      text TEXT NOT NULL,
      need INTEGER NOT NULL DEFAULT 1,
      responders TEXT NOT NULL DEFAULT '[]',  -- [{id, name}]
      status TEXT NOT NULL DEFAULT 'open',    -- open | done | failed
      message_id INTEGER,
      messages TEXT NOT NULL DEFAULT '[]',   -- [{c: chat, m: message id}] (a pair gets one copy per person)
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      closed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS wants_open ON wants(status, expires_at);
    CREATE INDEX IF NOT EXISTS wants_chat ON wants(chat_id, status);

    -- Посты кошки в чатах: уходят через 3 часа (game.js removeOldPosts). chat_id — где лежит сообщение:
    -- копия пары лежит в личке человека
    CREATE TABLE IF NOT EXISTS posts (
      chat_id INTEGER NOT NULL,
      message_id INTEGER NOT NULL,
      remove_at INTEGER NOT NULL,
      PRIMARY KEY (chat_id, message_id)
    );
    CREATE INDEX IF NOT EXISTS posts_due ON posts(remove_at);

    -- Подарки автора домам (src/gifts.js): одна строка на дом и рассылку; opened_* — кто открыл первым
    CREATE TABLE IF NOT EXISTS gifts (
      campaign TEXT NOT NULL,
      chat_id INTEGER NOT NULL,
      pet_id INTEGER NOT NULL,
      items TEXT NOT NULL,                   -- JSON ids at sending (opening gives by the cat's gender then)
      sent_at INTEGER NOT NULL,
      messages TEXT NOT NULL DEFAULT '[]',   -- [[chat, message id]] where the message lies (a pair: both private chats)
      quiet INTEGER NOT NULL DEFAULT 0,      -- 1: the cat was on «🔕 молчать» (chats.freq 'pause'): no message, the box waits in the game
      opened_at INTEGER,
      opened_by INTEGER,
      opened_name TEXT,
      PRIMARY KEY (campaign, chat_id)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS gifts_pet ON gifts(campaign, pet_id);
    -- кто уже видел открытый подарок своего дома: показывается каждому один раз
    CREATE TABLE IF NOT EXISTS gift_seen (
      campaign TEXT NOT NULL,
      pet_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      at INTEGER NOT NULL,
      PRIMARY KEY (campaign, pet_id, user_id)
    );

    -- Покупки за Telegram Stars
    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,                    -- invoice payload
      chat_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      item TEXT NOT NULL,
      stars INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', -- pending | paid | review (paid, nothing granted: refund)
      charge_id TEXT,
      created_at INTEGER NOT NULL,
      paid_at INTEGER
    );

    -- Переезды кошки между группами (кто унёс — секрет, раскрывается за звёзды)
    CREATE TABLE IF NOT EXISTS pet_moves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_id INTEGER NOT NULL,
      from_chat INTEGER NOT NULL,
      from_title TEXT NOT NULL,
      to_chat INTEGER NOT NULL,
      to_title TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS pet_moves_pet ON pet_moves(pet_id, id);
    CREATE INDEX IF NOT EXISTS pet_moves_from ON pet_moves(from_chat, id);
    CREATE TABLE IF NOT EXISTS pet_reveals (
      user_id INTEGER NOT NULL,
      move_id INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, move_id)
    );

    -- tapping (src/clicker.js): one counter per cat, energy per person and chat
    CREATE TABLE IF NOT EXISTS clicker (
      pet_id INTEGER PRIMARY KEY,
      purrs INTEGER NOT NULL,                 -- can be spent
      total INTEGER NOT NULL,                 -- ever earned, gives the level
      paw INTEGER NOT NULL,
      stamina INTEGER NOT NULL,
      motor INTEGER NOT NULL,
      idle_at INTEGER NOT NULL                -- purrs made on its own are counted from here
    );
    CREATE TABLE IF NOT EXISTS clicker_users (
      pet_id INTEGER NOT NULL,
      chat_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      energy REAL NOT NULL,
      energy_at INTEGER NOT NULL,
      taps INTEGER NOT NULL,
      golden_at INTEGER NOT NULL,             -- the next golden paw is not given before
      PRIMARY KEY (pet_id, chat_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT);
    -- the photo a person put into their own frame in the gallery (instead of the Telegram one); one per person
    CREATE TABLE IF NOT EXISTS portrait_photos (user_id INTEGER PRIMARY KEY, image TEXT NOT NULL, updated_at INTEGER NOT NULL);
    -- people who pressed Start in the bot's private chat: they get game news there
    CREATE TABLE IF NOT EXISTS subscribers (user_id INTEGER PRIMARY KEY, name TEXT, source TEXT, created_at INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);

    -- product events: no texts or names, uid / cid are salted HMACs (src/telemetry.js)
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at INTEGER NOT NULL,
      name TEXT NOT NULL,
      uid TEXT,
      cid TEXT,
      tag TEXT,
      ref INTEGER,
      n REAL
    );
    CREATE INDEX IF NOT EXISTS events_at ON events(at);
    -- what people sent on purpose: /feedback and the weekly rating
    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uid TEXT NOT NULL,
      cid TEXT,
      text TEXT,
      rating INTEGER,
      source TEXT NOT NULL,                  -- cmd | app | weekly
      created_at INTEGER NOT NULL
    );
    -- src/news.json entries already posted into the news channel (src/news.js)
    CREATE TABLE IF NOT EXISTS news_posted (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
  `);
  // lightweight migrations for databases created by older versions
  const addColumn = (table, col, def) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
    if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  };
  addColumn('pets', 'last_moved_at', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('pets', 'gender', "TEXT NOT NULL DEFAULT 'f'");
  addColumn('pets', 'breed', "TEXT NOT NULL DEFAULT ''");
  addColumn('pets', 'mischiefs', 'INTEGER NOT NULL DEFAULT 0'); // for the naughty perk: every third one finds something
  addColumn('wants', 'messages', "TEXT NOT NULL DEFAULT '[]'");
  addColumn('posts', 'foreign_msg', 'INTEGER NOT NULL DEFAULT 0'); // a player's card sent via the bot: only an admin bot deletes it
  addColumn('purchases', 'pet_id', 'INTEGER'); // which cat the order is for: a payment never goes to another cat
  addColumn('chats', 'kind', "TEXT NOT NULL DEFAULT 'group'"); // group | pair («котёнок на двоих»)
  addColumn('chats', 'invite', 'TEXT');
  addColumn('chats', 'house', 'TEXT'); // «дом»: a name the heart of the home gives; shown in the top instead of the group title
  // daily ration of the bot's own posts (game.takePost)
  addColumn('chats', 'post_day', "TEXT NOT NULL DEFAULT ''");
  addColumn('chats', 'post_n', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('chats', 'post_extra', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('chats', 'post_quiet', 'INTEGER NOT NULL DEFAULT 0'); // «мяу» started today that only the game shows (chats.freq)
  addColumn('chats', 'freq', "TEXT NOT NULL DEFAULT 'normal'"); // how often the cat writes into the group: FREQ_MODES in config.js
  addColumn('chats', 'egg_reminded', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('members', 'hidden_at', 'INTEGER NOT NULL DEFAULT 0'); // «🗑 Удалить» in «Твои котики» (game.hideHome); 0 = in the list
  addColumn('subscribers', 'fb_asked_at', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('subscribers', 'fb_never', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('feedback', 'status', "TEXT NOT NULL DEFAULT ''"); // the author's decision, see STATUSES in wishes.js
  addColumn('clicker_users', 'care', 'INTEGER NOT NULL DEFAULT 0'); // purrs for the care given before tapping existed
  addColumn('clicker', 'floor', 'INTEGER NOT NULL DEFAULT 0'); // the level a cat had on the old 10-level scale: never below it
  addColumn('clicker', 'rewarded', 'INTEGER NOT NULL DEFAULT 1'); // the last level whose coins and things were given
  // the author's statistics (src/stats.js): every query is bounded by a period and reads only that period's rows.
  // Indexes only, the data stays as it is
  db.exec(`
    CREATE INDEX IF NOT EXISTS actions_at ON actions(created_at, kind, user_id, chat_id);
    CREATE INDEX IF NOT EXISTS actions_user_at ON actions(user_id, created_at); -- seen before the period: new or back
    CREATE INDEX IF NOT EXISTS events_name_at ON events(name, at);
    CREATE INDEX IF NOT EXISTS events_uid_at ON events(uid, at); -- the same for those who only open and tap
    CREATE INDEX IF NOT EXISTS wants_at ON wants(created_at);
    CREATE INDEX IF NOT EXISTS fair_votes_at ON fair_votes(created_at);
  `);
  creditOldCare(db);
  keepOldClickLevels(db);
  doublePairPurrs(db);
  moveToWardrobeV3(db);
  return db;
}

/** The 10-level tapping scale before 29.12 (src/clicker.js has the 30-level one): only to know which level a cat had. */
export const OLD_CLICK_LEVELS = [0, 100, 500, 2000, 8000, 30000, 100000, 400000, 1500000, 5000000];
export const oldClickLevel = (total) => OLD_CLICK_LEVELS.findLastIndex((from) => total >= from) + 1;

/** Once (29.12): the 30-level scale starts steeper, so every cat keeps the level it had; rewards for it come at start
 *  (game.catchUpLevelRewards: the gift promised in the letter of 28.12). */
function keepOldClickLevels(db) {
  tx(db, () => {
    if (db.prepare(`SELECT 1 FROM kv WHERE k = 'click_levels_30'`).get()) return;
    const set = db.prepare('UPDATE clicker SET floor = ? WHERE pet_id = ?');
    let kept = 0;
    for (const r of db.prepare('SELECT pet_id, total FROM clicker').all()) {
      const level = oldClickLevel(r.total);
      if (level > 1) { set.run(level, r.pet_id); kept++; }
    }
    db.prepare(`INSERT INTO kv (k, v) VALUES ('click_levels_30', ?)`).run(String(kept));
  });
}

/** Once (30.12): from now on a pair's taps and care count ×PAIR_PURRS (src/clicker.js), and everything an alive pair cat
 *  purred before counts once more: its total is added to total and to purrs. The levels this reaches pay at start
 *  (game.catchUpLevelRewards: the feed shows «🎁», nobody gets a message). kv keeps how many cats were doubled. */
function doublePairPurrs(db) {
  tx(db, () => {
    if (db.prepare(`SELECT 1 FROM kv WHERE k = 'pair_purrs_x2'`).get()) return;
    const { changes } = db.prepare(`UPDATE clicker SET purrs = purrs + total, total = total + total
      WHERE total > 0 AND pet_id IN (SELECT id FROM pets WHERE status = 'alive' AND chat_id <= ?)`).run(PAIR_BASE);
    db.prepare(`INSERT INTO kv (k, v) VALUES ('pair_purrs_x2', ?)`).run(String(changes));
  });
}

/** Everything people did for the cat before the clicker becomes purrs once, by the same rule as in creditCare. */
/** Once: things bought in the PR #23 wardrobe become the same V3 things (owned, worn, and invoices not yet paid). */
function moveToWardrobeV3(db) {
  tx(db, () => {
    if (db.prepare(`SELECT 1 FROM kv WHERE k = 'wardrobe_v3_ids'`).get()) return;
    const save = db.prepare('UPDATE pets SET items = ?, equipped = ? WHERE id = ?');
    let moved = 0;
    for (const p of db.prepare(`SELECT id, gender, items, equipped FROM pets WHERE items LIKE '%"w\\_%' ESCAPE '\\' OR equipped LIKE '%"w\\_%' ESCAPE '\\'`).all()) {
      const items = JSON.parse(p.items || '[]'), equipped = JSON.parse(p.equipped || '{}');
      const next = [...new Set(items.map((id) => fromOldWardrobe(id, p.gender) || id).filter((id) => !/^w_/.test(id)))];
      const worn = Object.fromEntries(Object.entries(equipped).map(([slot, id]) => [slot, fromOldWardrobe(id, p.gender) || id]).filter(([, id]) => !/^w_/.test(id)));
      save.run(JSON.stringify(next), JSON.stringify(worn), p.id);
      moved++;
    }
    for (const r of db.prepare(`SELECT p.id, p.item, c.gender FROM purchases p LEFT JOIN pets c ON c.chat_id = p.chat_id AND c.status != 'gone' WHERE p.status = 'pending' AND p.item LIKE 'w\\_%' ESCAPE '\\'`).all()) {
      const to = fromOldWardrobe(r.item, r.gender || 'f');
      if (to) db.prepare('UPDATE purchases SET item = ? WHERE id = ?').run(to, r.id);
    }
    db.prepare(`INSERT INTO kv (k, v) VALUES ('wardrobe_v3_ids', ?)`).run(String(moved));
  });
}

function creditOldCare(db) {
  tx(db, () => {
    if (db.prepare(`SELECT 1 FROM kv WHERE k = 'clicker_old_care'`).get()) return;
    const now = Date.now();
    const rows = db.prepare(`SELECT pet_id, chat_id, user_id, SUM(n) * ${CARE_PURRS} AS care FROM (
      SELECT a.pet_id, a.chat_id, a.user_id, CASE a.kind WHEN 'game' THEN MIN(COUNT(*), ${REWARDED_GAMES_PER_DAY}) ELSE COUNT(*) END AS n
      FROM actions a JOIN pets p ON p.id = a.pet_id
      WHERE p.status = 'alive' AND a.kind IN (${[...CARE_KINDS, 'game'].map((k) => `'${k}'`).join(', ')})
      GROUP BY a.pet_id, a.chat_id, a.user_id, a.kind, a.day) GROUP BY pet_id, chat_id, user_id`).all();
    const person = db.prepare(`INSERT INTO clicker_users (pet_id, chat_id, user_id, energy, energy_at, taps, golden_at, care) VALUES (?, ?, ?, 0, 0, 0, 0, ?)
      ON CONFLICT(pet_id, chat_id, user_id) DO UPDATE SET care = excluded.care`);
    const cat = db.prepare(`INSERT INTO clicker (pet_id, purrs, total, paw, stamina, motor, idle_at) VALUES (?, ?, ?, 0, 0, 0, ?)
      ON CONFLICT(pet_id) DO UPDATE SET purrs = purrs + excluded.purrs, total = total + excluded.total`);
    for (const r of rows) { person.run(r.pet_id, r.chat_id, r.user_id, r.care); cat.run(r.pet_id, r.care, r.care, now); }
    db.prepare(`INSERT INTO kv (k, v) VALUES ('clicker_old_care', ?)`).run(String(now));
  });
}

export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
