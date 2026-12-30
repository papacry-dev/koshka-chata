// Карточка кошки: плашка с именем над комнатой открывает её (public/cat-card.js рисует). Что кошка прожила, по её же
// записям, и новое имя после приюта. До приюта имя меняется в коробке (game.restyle), там свои правила.
import { tx } from './db.js';
import { HOUR, dayKey, weekKey, monthKey } from './config.js';
import { fail, cleanName, leagueOf } from './util.js';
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
      const did = Object.fromEntries(all('SELECT kind, COUNT(*) AS n FROM actions WHERE pet_id = ? GROUP BY kind', pet.id).map((r) => [r.kind, r.n]));
      // finishGame logs «game:score»
      const games = all(`SELECT substr(detail, 1, instr(detail, ':') - 1) AS game, COUNT(*) AS n,
          MAX(CAST(substr(detail, instr(detail, ':') + 1) AS INTEGER)) AS best
        FROM actions WHERE pet_id = ? AND kind = 'game' GROUP BY 1 ORDER BY n DESC, best DESC`, pet.id)
        .filter((r) => Object.hasOwn(GAMES, r.game)).map(({ game, n, best }) => ({ game, n, best }));
      const { asked, heard } = one(`SELECT COUNT(*) AS asked, COALESCE(SUM(status = 'done'), 0) AS heard FROM wants WHERE pet_id = ? AND status != 'open'`, pet.id);
      const warm = all(`SELECT a.chat_id, m.name FROM actions a LEFT JOIN members m ON m.chat_id = a.chat_id AND m.user_id = a.user_id
        WHERE a.pet_id = ? AND a.kind = 'warm' ORDER BY a.id`, pet.id);
      const came = one('SELECT created_at AS at FROM pet_moves WHERE pet_id = ? AND to_chat = ? ORDER BY id DESC LIMIT 1', pet.id, chatId)?.at;
      const month = monthKey(now), league = leagueOf(chatId);
      const ranking = this.weekRanking(weekKey(now), league);
      return {
        today: dayKey(now),
        adopted: { day: dayKey(pet.hatched_at), by: warm.every((w) => w.chat_id === chatId) ? warm.map((w) => w.name || 'Кто-то') : null },
        came: came ? dayKey(came) : null,
        moves: one('SELECT COUNT(*) AS n FROM pet_moves WHERE pet_id = ?', pet.id).n,
        house: this.getChat(chatId)?.house || null,
        did, games, meows: { asked, heard }, mischiefs: pet.mischiefs || 0, sweet: pet.counters.sweet || 0,
        tour: { rank: ranking.findIndex((r) => r.chat_id === chatId) + 1 || null, of: ranking.length, league },
        fair: {
          month,
          entered: !!one('SELECT 1 FROM fair_entries WHERE month = ? AND chat_id = ? AND pet_id = ?', month, chatId, pet.id),
          shows: all(`SELECT r.month, r.rank, (SELECT COUNT(*) FROM fair_results x WHERE x.month = r.month) AS of
            FROM fair_results r WHERE r.pet_id = ? ORDER BY r.month DESC LIMIT 2`, pet.id).map(({ month: m, rank, of }) => ({ month: m, rank, of })),
        },
        grace: this.fairScores(pet, null, month).fitness, // the show's «Грация»: strength, agility and health
        rename: this.renameRule(chatId, userId, undefined, now),
      };
    },
  });
}
