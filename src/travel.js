// Переезды кошки между группами: «отнести в другую группу», история, раскрытие «кто унёс» за звёзды.
import crypto from 'node:crypto';
import { tx } from './db.js';
import { HOUR } from './config.js';
import { MOVE } from '../public/shared.js';
import { fail } from './util.js';
import { stickerButtons, eventButton } from './life.js';

export function installTravel(Game) {
  Object.assign(Game.prototype, {
    /** Can this user carry the cat away right now? Returns {ok, reason}. */
    moveCheck(pet, userId, now = Date.now()) {
      if (!pet || pet.status !== 'alive') return { ok: false, reason: 'Котёнка ещё не приютили — его пока нельзя уносить' };
      const left = pet.last_moved_at + MOVE.cooldownHours * HOUR - now;
      if (left > 0) return { ok: false, reason: `Только что переехали, ещё привыкает. Можно снова через ${Math.ceil(left / HOUR)} ч` };
      const aff = this.db.prepare('SELECT affinity FROM members WHERE chat_id = ? AND user_id = ?').get(pet.chat_id, userId)?.affinity || 0;
      if (aff < MOVE.minAffinity) return { ok: false, reason: `К малознакомым на руки не идут 😼 Сначала подружитесь: корми, гладь, откликайся на «мяу» (любовь ${Math.floor(aff)} из ${MOVE.minAffinity})` };
      return { ok: true };
    },

    /** User's other groups where the cat could move (the bot must know the user is there). */
    moveTargets(chatId, userId) {
      return this.userChats(userId).filter((c) => c.chat_id !== chatId)
        .map((c) => ({ chat_id: c.chat_id, title: c.title, busy: !!c.status, pet_name: c.pet_name }));
    },

    movePet(fromChat, toChat, userId) {
      return tx(this.db, () => {
        if (fromChat === toChat) fail('Это та же группа');
        const pet = this.getPet(fromChat);
        const chk = this.moveCheck(pet, userId);
        if (!chk.ok) fail(chk.reason);
        if (this.loadPet(toChat)) fail('В той группе уже есть питомец — одна кошка на группу');
        const to = this.getChat(toChat);
        if (!to) fail('Бота нет в той группе — сначала добавьте его туда');
        const from = this.getChat(fromChat);
        const now = Date.now();
        const name = this.memberName(fromChat, userId);
        this.db.prepare(`INSERT INTO pet_moves (pet_id, from_chat, from_title, to_chat, to_title, user_id, user_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(pet.id, fromChat, from?.title || 'Чат', toChat, to.title, userId, name, now);

        // close the old chat's «мяу»
        const open = this.openWant(fromChat);
        if (open) {
          this.db.prepare(`UPDATE wants SET status = 'failed', closed_at = ? WHERE id = ?`).run(now, open.id);
          this.editWant(open, `🐈 ${pet.name}: ${open.text}\n\n🧳 {Кота|Кошку} унесли в другую группу.`, { gender: pet.gender, pet, moment: { kind: 'moved', away: true } }, stickerButtons(pet, open, 'moved'));
        }
        pet.chat_id = toChat;
        pet.last_moved_at = now;
        pet.next_want_at = now + 30 * 60e3;
        pet.offended_until = 0;
        this.savePet(pet);
        this.db.prepare('UPDATE pets SET chat_id = ? WHERE id = ?').run(toChat, pet.id);
        // the carrier is the only person the cat knows in the new place
        this.addAffinity(toChat, userId, 5);

        const stays = this.petHistory(pet, null).stays.length;
        this.notify(fromChat, `🧳 {Кота|Кошку} ${pet.name} унесли в другую группу — «${to.title}»!\n\nКто унёс — секрет 🤫 Узнать можно в игре за ⭐. А у вас теперь пусто: можно взять нового котёнка.`, { button: 'Узнать, кто унёс', gender: pet.gender, kind: 'always', pet, moment: { kind: 'moved', away: true }, stickerButton: eventButton(this.say(pet, `🧳 {Кота|Кошку} ${pet.name} унесли`), 'узнать, кто') });
        this.notify(toChat, `📦 К вам принесли {кота|кошку} ${pet.name}!\n\n${stays > 2 ? `{Он|Она} уже пожил{|а} в ${stays - 1} группах.` : `Раньше {он жил|она жила} в «${from?.title || 'другом чате'}».`} Кто принёс — секрет 🤫\n{Он|Она} пока никого тут не знает: гладьте, кормите и откликайтесь на «мяу», чтобы подружиться.`, { button: 'Познакомиться', gender: pet.gender, kind: 'always', pet, moment: { kind: 'moved' }, stickerButton: eventButton(`📦 ${pet.name} теперь у вас`, 'познакомиться') });
        return { ok: true, to: toChat };
      });
    },

    revealed(userId, moveId) {
      return !!this.db.prepare('SELECT 1 FROM pet_reveals WHERE user_id = ? AND move_id = ?').get(userId, moveId);
    },

    /** Where the cat lived and who carried her (names hidden unless the viewer unlocked them). */
    petHistory(pet, viewerId) {
      const moves = this.db.prepare('SELECT * FROM pet_moves WHERE pet_id = ? ORDER BY id').all(pet.id);
      const stays = [];
      const originTitle = moves.length ? moves[0].from_title : (this.getChat(pet.chat_id)?.title || 'Чат');
      stays.push({ title: originTitle, from: pet.created_at, to: moves[0]?.created_at ?? null });
      moves.forEach((m, i) => stays.push({ title: m.to_title, from: m.created_at, to: moves[i + 1]?.created_at ?? null }));
      return {
        stays,
        moves: moves.map((m) => {
          const open = viewerId != null && (m.user_id === viewerId || this.revealed(viewerId, m.id));
          return { id: m.id, from: m.from_title, to: m.to_title, at: m.created_at, who: open ? m.user_name : null, mine: m.user_id === viewerId };
        }),
      };
    },

    /** Cats that were carried away from this chat. */
    departedCats(chatId, viewerId) {
      return this.db.prepare(`SELECT m.*, p.name, p.look, p.stage FROM pet_moves m JOIN pets p ON p.id = m.pet_id
        WHERE m.from_chat = ? ORDER BY m.id DESC LIMIT 5`).all(chatId)
        .map((m) => ({
          id: m.id, name: m.name, look: JSON.parse(m.look), stage: m.stage, to: m.to_title, at: m.created_at,
          who: m.user_id === viewerId || this.revealed(viewerId, m.id) ? m.user_name : null,
        }));
    },

    /** A viewer may unlock a move they can see: of the current cat or of a cat that left their chat. */
    createRevealPurchase(chatId, userId, moveId) {
      const m = this.db.prepare('SELECT * FROM pet_moves WHERE id = ?').get(moveId);
      if (!m) fail('Нет такого переезда');
      const pet = this.loadPet(chatId);
      if (!(m.from_chat === chatId || pet?.id === m.pet_id)) fail('Этот переезд отсюда не виден');
      if (m.user_id === userId || this.revealed(userId, moveId)) fail('Ты уже знаешь, кто это 😉');
      const id = `r${crypto.randomBytes(9).toString('hex')}`;
      this.db.prepare('INSERT INTO purchases (id, chat_id, user_id, item, stars, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, chatId, userId, `reveal:${moveId}`, MOVE.revealStars, Date.now());
      return { id, amount: MOVE.revealStars, title: 'Кто унёс питомца?', description: `Узнать, кто перенёс питомца из «${m.from_title}» в «${m.to_title}». Увидишь только ты.` };
    },
  });
}
