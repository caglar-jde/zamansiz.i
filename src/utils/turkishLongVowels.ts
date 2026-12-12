/**
 * Adds the circumflex (â, û) to common Turkish words whose vowel is read long or soft,
 * so on-screen text is correct and voices read "mesâfe" with the long a, not "mesafe".
 * Only unambiguous words are listed; words like "alem/âlem" or "hal/hâl" are left to
 * the script writer, because their meaning decides the spelling.
 */

interface LongVowelRule {
  /** lower-case plain form as typed without the circumflex */
  plain: string;
  /** lower-case marked form */
  marked: string;
  /** true: only the bare word (no suffix) is changed */
  exact?: boolean;
  /** suffix starts that mean a different word (e.g. "mekan" + "ik" = mekanik) */
  notBefore?: string[];
}

const RULES: LongVowelRule[] = [
  // longer forms first, so "fedakar" becomes "fedâkâr" and not "fedâkar"
  {plain: 'fedakar', marked: 'fedâkâr'},
  {plain: 'feda', marked: 'fedâ'},
  {plain: 'vefa', marked: 'vefâ', notBefore: ['t']},
  {plain: 'cefa', marked: 'cefâ'},
  {plain: 'elveda', marked: 'elvedâ'},
  {plain: 'veda', marked: 'vedâ'},
  {plain: 'rıza', marked: 'rızâ'},
  {plain: 'beka', marked: 'bekâ', notBefore: ['r']},
  {plain: 'hatıra', marked: 'hâtıra'},
  {plain: 'nadir', marked: 'nâdir'},
  {plain: 'zalim', marked: 'zâlim'},
  {plain: 'mazi', marked: 'mâzi'},
  {plain: 'fani', marked: 'fâni', notBefore: ['l']},
  {plain: 'şair', marked: 'şâir'},
  {plain: 'kamil', marked: 'kâmil'},
  {plain: 'adil', marked: 'âdil'},
  {plain: 'dua', marked: 'duâ', notBefore: ['yen', 'r', 'lit']},
  {plain: 'mana', marked: 'mânâ', notBefore: ['v', 'st', 'gat', 'ken', 'ş', 't']},
  {plain: 'ebedi', marked: 'ebedî', exact: true},
  {plain: 'ezeli', marked: 'ezelî', exact: true},
  {plain: 'manevi', marked: 'mânevî', exact: true},
  {plain: 'insani', marked: 'insanî', exact: true},
  {plain: 'mesafe', marked: 'mesâfe'},
  {plain: 'hikaye', marked: 'hikâye'},
  {plain: 'rüzgar', marked: 'rüzgâr'},
  {plain: 'dükkan', marked: 'dükkân'},
  {plain: 'kağıt', marked: 'kâğıt'},
  {plain: 'kainat', marked: 'kâinat'},
  {plain: 'mekan', marked: 'mekân', notBefore: ['ik', 'iz']},
  {plain: 'imkan', marked: 'imkân'},
  {plain: 'lakin', marked: 'lâkin'},
  {plain: 'halbuki', marked: 'hâlbuki'},
  {plain: 'yegane', marked: 'yegâne'},
  {plain: 'mahkum', marked: 'mahkûm'},
  {plain: 'sükunet', marked: 'sükûnet'},
  {plain: 'sükut', marked: 'sükût'},
  {plain: 'şikayet', marked: 'şikâyet'},
  {plain: 'nikah', marked: 'nikâh'},
  {plain: 'kabus', marked: 'kâbus'},
  {plain: 'kahin', marked: 'kâhin'},
  {plain: 'dergah', marked: 'dergâh'},
  {plain: 'aşık', marked: 'âşık'},
  {plain: 'aşığ', marked: 'âşığ'},
  {plain: 'hala', marked: 'hâlâ', exact: true},
  {plain: 'kafi', marked: 'kâfi', exact: true},
];

const LETTER = 'A-Za-zÇĞİIÖŞÜçğıiöşüÂÎÛâîû';

function matchCase(source: string, marked: string): string {
  const upper = source.toLocaleUpperCase('tr-TR');
  const lower = source.toLocaleLowerCase('tr-TR');
  if (source === upper && source !== lower && source.length > 1) {
    return marked.toLocaleUpperCase('tr-TR');
  }
  const first = source.charAt(0);
  if (first === first.toLocaleUpperCase('tr-TR') && first !== first.toLocaleLowerCase('tr-TR')) {
    return marked.charAt(0).toLocaleUpperCase('tr-TR') + marked.slice(1);
  }
  return marked;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const COMPILED = RULES.map((rule) => {
  const letters = rule.plain
    .split('')
    .map((ch) => {
      const up = ch.toLocaleUpperCase('tr-TR');
      return up === ch ? escapeRegExp(ch) : `[${escapeRegExp(ch)}${escapeRegExp(up)}]`;
    })
    .join('');
  const after = rule.exact
    ? `(?![${LETTER}])`
    : rule.notBefore && rule.notBefore.length > 0
      ? `(?!${rule.notBefore.map(escapeRegExp).join('|')})`
      : '';
  return {rule, re: new RegExp(`(?<![${LETTER}])(${letters})${after}`, 'g')};
});

const ACCIDENTAL_CIRCUMFLEX_FIXES: Array<{wrong: string; clean: string}> = [
  {wrong: 'aynâ', clean: 'ayna'},
  {wrong: 'insân', clean: 'insan'},
  {wrong: 'zamân', clean: 'zaman'},
  {wrong: 'hayât', clean: 'hayat'},
  {wrong: 'dünyâ', clean: 'dünya'},
  {wrong: 'rüyâ', clean: 'rüya'},
  {wrong: 'sabâh', clean: 'sabah'},
];

const COMPILED_FIXES = ACCIDENTAL_CIRCUMFLEX_FIXES.map((fix) => {
  const letters = fix.wrong
    .split('')
    .map((ch) => {
      const up = ch.toLocaleUpperCase('tr-TR');
      return up === ch ? escapeRegExp(ch) : `[${escapeRegExp(ch)}${escapeRegExp(up)}]`;
    })
    .join('');
  return {clean: fix.clean, re: new RegExp(`(?<![${LETTER}])(${letters})`, 'g')};
});

export function applyTurkishLongVowelMarks(text: string): string {
  let out = String(text ?? '');
  for (const {clean, re} of COMPILED_FIXES) {
    out = out.replace(re, (m: string) => matchCase(m, clean));
  }
  for (const {rule, re} of COMPILED) {
    out = out.replace(re, (m: string) => matchCase(m, rule.marked));
  }
  return out;
}

/** Instruction for the script writer (Gemini) so it marks long vowels itself. */
export const TURKISH_LONG_VOWEL_PROMPT_RULE =
  '- ŞAPKALI HARF (UZUN OKUNUŞ) — ÇOK ÖNEMLİ: Seslendirici kelimeyi yazıldığı gibi okur. Arapça/Farsça kökenli olup ünlüsü uzun ya da ince okunan kelimeleri şapkayla (â, î, û) yaz ki doğru telaffuz edilsin: fedâ, fedâkâr, vefâ, vedâ, elvedâ, cefâ, rızâ, bekâ, hâtıra, mâzi, fâni, nâdir, zâlim, şâir, âdil, duâ, mânâ, ebedî, ezelî, mânevî, mesâfe, hâlâ (henüz anlamında), hikâye, rüzgâr, kâğıt, dükkân, mekân, imkân(sız), kâinat, âşık, lâkin, hâlbuki, yegâne, mahkûm, sükût, sükûnet, şikâyet, kâbus, kâhin, âlem (dünya anlamında), hâl (durum anlamında). Şapkayı yalnızca bu tür uzun/ince okunan ünlülerde kullan; ayna, zaman, insan, hayat, dünya, rüya gibi sıradan kelimelere ASLA şapka ekleme.';

/**
 * Applies the marks to every string inside a JSON-like value, skipping keys whose
 * values are ids or hashtags (a hashtag must stay as people search it).
 */
export function applyTurkishLongVowelMarksDeep<T>(
  value: T,
  skipKeys: ReadonlySet<string> = new Set(['hashtags', 'setting', 'pose', 'prop', 'mood', 'style', 'id']),
): T {
  if (typeof value === 'string') return applyTurkishLongVowelMarks(value) as unknown as T;
  if (Array.isArray(value)) {
    return value.map((v) => applyTurkishLongVowelMarksDeep(v, skipKeys)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = skipKeys.has(k) ? v : applyTurkishLongVowelMarksDeep(v, skipKeys);
    }
    return out as T;
  }
  return value;
}
