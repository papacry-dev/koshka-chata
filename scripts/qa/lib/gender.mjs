// Words that give the cat's gender away, gathered from the game's own forms: «поел{|а}» gives поел / поела,
// «{кот|кошка}» gives кот / кошка, «{Кот болеет|Кошка болеет}» gives кот / кошка. On a tom's screen a word met only
// as the right part is wrong; on a cat's, a word met only as the left part. Words that are both (in other phrases),
// and the forms of people («покормил(а)»), are not counted.
import fs from 'node:fs';
import path from 'node:path';

const WORD = /[А-Яа-яЁё]+/g;

function sources(root) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!['svg', 'sfx', 'museum', 'atelier-icons'].includes(e.name)) walk(p); } else if (/\.(m?js|json)$/.test(e.name)) out.push(p);
    }
  };
  walk(path.join(root, 'public'));
  walk(path.join(root, 'src'));
  return out.map((f) => fs.readFileSync(f, 'utf8'));
}

/** { male: Set, female: Set, weak: Set } of lower-case words; weak ones (pronouns) are only reported, not failed. */
export function genderWords(root) {
  const male = new Set(), female = new Set(), bothSides = new Set(), strong = new Set();
  const pair = /([А-Яа-яЁё]*)\{([^{}|\n]*)\|([^{}|\n]*)\}([А-Яа-яЁё]*)/g;
  for (const src of sources(root)) {
    for (const m of src.matchAll(pair)) {
      const [, pre, a, b, post] = m;
      if (!/[А-Яа-яЁё]/.test(a + b)) continue;
      const wa = `${pre}${a}${post}`.match(WORD) || [], wb = `${pre}${b}${post}`.match(WORD) || [];
      // the words that differ between the two forms, position by position
      const n = Math.max(wa.length, wb.length);
      for (let i = 0; i < n; i++) {
        const x = (wa[i] || '').toLowerCase(), y = (wb[i] || '').toLowerCase();
        if (x === y) continue;
        if (x) male.add(x);
        if (y) female.add(y);
        // a verb or a short adjective about the cat itself (поел / поела, обиделся / обиделась, пришёл / пришла, голоден /
        // голодна) can only be about the cat; an adjective (редкий / редкая) may agree with another word («редкая порода»)
        if (x && y && (y === `${x}а` || (/лся$/.test(x) && /лась$/.test(y)) || (/ёл$/.test(x) && /ла$/.test(y)) || (/ен$/.test(x) && /на$/.test(y)))) { strong.add(x); strong.add(y); }
      }
      for (const w of [...wa, ...wb]) bothSides.add(w.toLowerCase());
    }
  }
  const onlyMale = new Set([...male].filter((w) => !female.has(w)));
  const onlyFemale = new Set([...female].filter((w) => !male.has(w)));
  // the rest (pronouns, adjectives, nouns) also live in phrases about other things: «он будет мяукать» of a kitten,
  // «её» of a game, «редкая порода»; they are listed for a look, not failed
  const pronouns = new Set(['он', 'она', 'его', 'её', 'ее', 'ему', 'ей', 'ней', 'нему', 'него', 'неё', 'сам', 'сама', 'один', 'одна', 'был', 'была', 'мой', 'моя', 'твой', 'твоя', 'ваш', 'ваша', 'наш', 'наша']);
  const weak = new Set([...onlyMale, ...onlyFemale].filter((w) => !strong.has(w) || pronouns.has(w)));
  return { male: onlyMale, female: onlyFemale, weak };
}

/**
 * Words of the other gender in a text about a cat of `gender` ('m' | 'f'). Returns [{ word, strong, around }].
 * A person's form «покормил(а)», «Ты откликнулся(ась)» is skipped: it is about whoever acted.
 */
export function wrongGender(text, gender, dict) {
  const bad = gender === 'm' ? dict.female : dict.male;
  const out = [];
  for (const m of String(text).matchAll(WORD)) {
    const w = m[0].toLowerCase();
    if (!bad.has(w)) continue;
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 1);
    if (after === '(') continue;
    // the word agrees with a noun next to it, not with the cat: «пришёл подарок», «редкая порода»
    if (/^\s+(подарок|подарки|порода|породы|наряд|набор)/.test(text.slice(m.index + m[0].length, m.index + m[0].length + 12))) continue;
    out.push({ word: m[0], strong: !dict.weak.has(w), around: text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ') });
  }
  return out;
}
