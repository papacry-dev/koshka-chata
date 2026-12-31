// Карточка кошки: плашка с именем над комнатой открывает её (public/cat-card.js рисует). Что кошка прожила, по её же
// записям, и новое имя после приюта. До приюта имя меняется в коробке (game.restyle), там свои правила.
import { tx } from './db.js';
import { HOUR, dayKey, weekKey, monthKey } from './config.js';
import { fail, cleanName, leagueOf, leagueSql } from './util.js';
import { GAMES } from '../public/shared.js';

// Who may give an adopted cat a new name and how often: the default put to the owner on 31.12, all of it here.
// A group: its admins in Telegram and the heart of the home (the centre of the gallery); a pair «на двоих»: both of them.
// Free, one new name a day for the whole home, not one each. No message to the chat: the feed says who renamed.
export const RENAME_GAP = 24 * HOUR;
const RENAME_WHO = 'Новое имя дают админы группы и сердце дома — тот, кто больше всех заботится';
const RENAME_DAILY = 'Новое имя — раз в сутки';
const renamedKey = (chatId) => `renamed:${chatId}`;

export function installCatCard(Game) {
  Object.assign(Game.prototype, {
    /** May this person rename the chat's cat now? { can, note, at }: note is the line under the button,
     *  at is when the home may rename again. `admin`: is the person an admin of the group in Telegram. */
    renameRule(chatId, userId, { admin = this.groupAdmin(chatId, userId) } = {}, now = Date.now()) {
      if (this.loadPet(chatId)?.status !== 'alive') return { can: false, note: 'Пока котёнок в коробке, имя меняется там' };
      const may = this.isPair(chatId) ? this.isMember(chatId, userId) : admin || this.canNameHouse(chatId, userId);
      if (!may) return { can: false, note: RENAME_WHO };
      const at = Number(this.kvGet(renamedKey(chatId)) || 0) + RENAME_GAP;
      if (now < at) return { can: false, note: `${RENAME_DAILY}. Можно снова через ${Math.ceil((at - now) / HOUR)} ч`, at };
      return { can: true, note: RENAME_DAILY };
    },

    /** A new name for the adopted cat, cleaned as in the box. The feed shows «✏️ Аня переименовал(а): Рыжик → Огонёк». */
    renamePet(chatId, userId, raw, { admin = this.groupAdmin(chatId, userId) } = {}, now = Date.now()) {
      return tx(this.db, () => {
        const pet = this.getPet(chatId, now);
        if (!pet) fail('Питомца нет');
        if (pet.status !== 'alive') fail('Котёнка ещё не приютили — имя меняется в коробке');
        const rule = this.renameRule(chatId, userId, { admin }, now);
        if (!rule.can) fail(rule.note);
        const name = cleanName(raw);
        if (!name) fail('Имя не может быть пустым');
        if (name === pet.name) fail(this.say(pet, 'Это и так {его|её} имя 😼'));
        const from = pet.name;
        pet.name = name;
        this.savePet(pet);
        this.kvSet(renamedKey(chatId), String(now));
        this.logAction(pet, userId, 'rename', JSON.stringify({ from, to: name }));
        return { ok: true, from, to: name };
      });
    },

    /**
     * The card's numbers: what was done for this cat in all its homes (actions, «мяу», mini-games), how it was adopted,
     * the week's tournament and the show, and who may rename it. A cat carried in from another group does not tell
     * who took it in there (as clickerView's top). The rest (needs, level, love) the app has in state already.
     */
    petCard(chatId, userId, now = Date.now()) {
      const pet = this.getPet(chatId, now);
      if (pet?.status !== 'alive') fail('Карточка появится, когда котёнка приютят');
      const all = (sql, ...args) => this.db.prepare(sql).all(...args);
      const one = (sql, ...args) => this.db.prepare(sql).get(...args);
      // one pass over the cat's records (actions has no index by cat): every kind counted, the mini-games by game
      // (finishGame logs «game:score»), who caressed it in the box («chat:user», in that order)
      const did = {}, games = [], warm = [];
      for (const r of all(`SELECT kind, CASE kind WHEN 'game' THEN substr(detail, 1, instr(detail, ':') - 1) WHEN 'warm' THEN chat_id || ':' || user_id ELSE '' END AS sub,
          COUNT(*) AS n, MAX(CAST(substr(detail, instr(detail, ':') + 1) AS INTEGER)) AS best, MIN(id) AS first
        FROM actions WHERE pet_id = ? GROUP BY kind, sub ORDER BY first`, pet.id)) {
        did[r.kind] = (did[r.kind] || 0) + r.n;
        if (r.kind === 'game' && Object.hasOwn(GAMES, r.sub)) games.push({ game: r.sub, n: r.n, best: r.best });
        if (r.kind === 'warm') warm.push(r.sub.split(':').map(Number));
      }
      games.sort((a, b) => b.n - a.n || b.best - a.best);
      const { asked, heard } = one(`SELECT COUNT(*) AS asked, COALESCE(SUM(status = 'done'), 0) AS heard FROM wants WHERE pet_id = ? AND status != 'open'`, pet.id);
      const came = one('SELECT created_at AS at FROM pet_moves WHERE pet_id = ? AND to_chat = ? ORDER BY id DESC LIMIT 1', pet.id, chatId)?.at;
      const month = monthKey(now), league = leagueOf(chatId);
      const ranking = this.weekRanking(weekKey(now), league);
      return {
        today: dayKey(now),
        adopted: { day: dayKey(pet.hatched_at), by: warm.every(([c]) => c === chatId) ? warm.map(([c, u]) => this.memberName(c, u)) : null },
        came: came ? dayKey(came) : null,
        moves: one('SELECT COUNT(*) AS n FROM pet_moves WHERE pet_id = ?', pet.id).n,
        house: this.getChat(chatId)?.house || null,
        did, games, meows: { asked, heard }, mischiefs: pet.mischiefs || 0, sweet: pet.counters.sweet || 0,
        tour: { rank: ranking.findIndex((r) => r.chat_id === chatId) + 1 || null, of: ranking.length, league },
        fair: {
          month,
          entered: !!one('SELECT 1 FROM fair_entries WHERE month = ? AND chat_id = ? AND pet_id = ?', month, chatId, pet.id),
          // the place of a show in two leagues (from January 2027) is of the home's league: «в январе 2-е из 5 пар»
          shows: all('SELECT month, rank, chat_id FROM fair_results WHERE pet_id = ? ORDER BY month DESC LIMIT 2', pet.id).map(({ month: m, rank, chat_id: at }) => {
            const lg = this.fairLeague(m, at);
            return { month: m, rank, of: one(`SELECT COUNT(*) AS n FROM fair_results WHERE month = ?${leagueSql('chat_id', lg)}`, m).n, league: lg };
          }),
        },
        grace: this.fairScores(pet, null, month).fitness, // the show's «Грация»: strength, agility and health
        rename: this.renameRule(chatId, userId, undefined, now),
      };
    },
  });
}
