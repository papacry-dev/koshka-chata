// Which home the game opens at start (boot() in app.js), and whose cat is asked for together with /api/me: when the home
// is known before /api/me answers, its /api/state goes out at the same time, one trip to the server instead of two.
// No DOM: test/boot-chat.test.js runs it in node.

const START = /^g(\d{1,20})(?:-([a-z]{1,12}))?$/;
/** A «g…» start link (a button in a group) → the group's id, anything else → null; the same rule as decodeChat in src/telegram.js. */
export function chatOfStart(param) {
  const m = START.exec(param || '');
  return m ? -Number(m[1]) : null;
}
const TABS = ['pet', 'games', 'fair', 'shop'];
/** The tab a «g…-tab» link opens the home on («g100500-games»: the play «мяу» in the chat), else null. */
export function tabOfStart(param) {
  const tab = START.exec(param || '')?.[2];
  return TABS.includes(tab) ? tab : null;
}

/** What is known before /api/me. initData (Telegram) has the start link and who opens; in DEV ?invite and ?go=pair stand for
 *  the links «p…» and «newpair», ?start for any other (?start=g100500-games: a button of the play «мяу»).
 *  ?chat is the address; last and lastBy are the home last opened on this phone and by whom
 *  (localStorage, written only once a home really opened). The last visit counts only for a Telegram user: DEV in a browser
 *  lets anyone into any chat and starts with a new database, so an old visit would make the player a member of a home they
 *  did not open. */
export function startHints({ initData = '', search = '', dev = false, last = null, lastBy = null }) {
  const init = new URLSearchParams(initData), qs = new URLSearchParams(search);
  let user = null;
  try { user = initData ? JSON.parse(init.get('user')).id ?? null : null; } catch {}
  const devStart = !dev ? '' : qs.get('invite') ? `p${qs.get('invite')}` : qs.get('go') === 'pair' ? 'newpair' : qs.get('start') || '';
  return {
    start: init.get('start_param') || devStart,
    chat: Number(qs.get('chat')) || null,
    last: Number(last) || null,
    mine: user !== null && lastBy !== null && String(user) === String(lastBy),
  };
}

/** The home whose cat is asked for together with /api/me, or null: the address, a «g…» link, the last visit by the same
 *  person, in the order boot follows. Any other start link (an invitation «p…», «newpair») leads past one's homes: nothing. */
export function earlyChat({ start, chat, last, mine }) {
  if (start && !chatOfStart(start)) return null;
  return chat || chatOfStart(start) || (mine ? last : null);
}

/** The home boot opens once /api/me is in, when it is not an invitation or a new pair: the address, the start link, the last
 *  visit while it is still one of the player's homes, the only home; null shows the list of cats. */
export function firstChat(me, { chat, last }) {
  return chat || me.startChat || (me.chats.some((c) => c.chat_id === last) ? last : null) || (me.chats.length === 1 ? me.chats[0].chat_id : null);
}
