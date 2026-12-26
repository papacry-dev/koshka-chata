// «Котёнок на двоих»: виртуальный дом на двоих по приглашению (без группы в Telegram).
import crypto from 'node:crypto';
import { tx } from './db.js';
import { fail, PAIR_BASE, isPairId } from './util.js';

export function installPairs(Game) {
  Object.assign(Game.prototype, {
    isPair(chatId) { return isPairId(chatId); },
    pairMembers(chatId) {
      return this.db.prepare('SELECT user_id, name FROM members WHERE chat_id = ? ORDER BY rowid').all(chatId);
    },

    createPair(user) {
      // a pair still waiting for the second person is reused — tapping the button twice must not make two homes
      const waiting = this.db.prepare(`SELECT c.chat_id, c.invite FROM chats c JOIN members m ON m.chat_id = c.chat_id
        WHERE c.kind = 'pair' AND m.user_id = ? AND (SELECT COUNT(*) FROM members x WHERE x.chat_id = c.chat_id) = 1
        ORDER BY c.created_at DESC LIMIT 1`).get(user.id);
      if (waiting) return { chat: waiting.chat_id, invite: waiting.invite, reused: true };
      return tx(this.db, () => {
        const n = Number(this.kvGet('pair_seq') || 0) + 1;
        this.kvSet('pair_seq', String(n));
        const chatId = PAIR_BASE - n;
        const invite = crypto.randomBytes(6).toString('base64url');
        const name = [user.first_name, user.last_name].filter(Boolean).join(' ').slice(0, 40) || 'Без имени';
        this.db.prepare(`INSERT INTO chats (chat_id, title, created_at, kind, invite) VALUES (?, ?, ?, 'pair', ?)`)
          .run(chatId, `${name} 💞 …`, Date.now(), invite);
        this.touchMember(chatId, user);
        return { chat: chatId, invite };
      });
    },

    pairByInvite(code) {
      if (!/^[\w-]{4,20}$/.test(code || '')) return null;
      return this.db.prepare(`SELECT * FROM chats WHERE kind = 'pair' AND invite = ?`).get(code);
    },

    /** Who invites (for the «принять приглашение» screen). */
    invitePreview(code, userId) {
      const c = this.pairByInvite(code);
      if (!c) return null;
      const members = this.pairMembers(c.chat_id);
      const full = members.length >= 2;
      const pet = full ? this.loadPet(c.chat_id) : null;
      return {
        chat: c.chat_id, from: members[0]?.name || 'Кто-то', full, mine: members.some((m) => m.user_id === userId),
        // a full pair: show whose kitten it is, so a forwarded link reads as «у них уже есть», not as an error
        ...(full ? { names: members.slice(0, 2).map((m) => m.name), pet: pet && { name: pet.name, look: pet.look, stage: pet.stage, status: pet.status, gender: pet.gender, breed: pet.breed } } : {}),
      };
    },

    joinPair(code, user) {
      return tx(this.db, () => {
        const c = this.pairByInvite(code);
        if (!c) fail('Приглашение не найдено или устарело');
        const members = this.pairMembers(c.chat_id);
        if (members.some((m) => m.user_id === user.id)) return { chat: c.chat_id };
        if (members.length >= 2) fail('Здесь уже двое 💞 Котёнок на двоих — только для двоих');
        this.touchMember(c.chat_id, user);
        const all = this.pairMembers(c.chat_id);
        this.db.prepare('UPDATE chats SET title = ? WHERE chat_id = ?').run(all.map((m) => m.name.split(' ')[0]).join(' 💞 '), c.chat_id);
        this.notify(c.chat_id, `💞 ${all[1].name} принял(а) приглашение ${all[0].name}!\n\nТеперь у вас общий дом. ${this.loadPet(c.chat_id) ? 'Заботьтесь о питомце вместе 🐾' : 'Откройте коробку — там вас ждёт котёнок 📦'}`, { button: 'Открыть', kind: 'always' });
        return { chat: c.chat_id };
      });
    },
  });
}
