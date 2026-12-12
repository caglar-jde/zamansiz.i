import {applyTurkishLongVowelMarks} from './turkishLongVowels.ts';
/**
 * Pure TTS pronunciation normalizer for foreign & proper nouns inside Turkish narration,
 * plus stale-voiceover detection for manual scene edits.
 *
 * Keeps on-screen captions and editable text in their authentic spelling while ensuring
 * Neural & Gemini TTS engines pronounce names like "Seneca", "Nietzsche", "Marcus Aurelius",
 * "Camus", "Schopenhauer", "Descartes", "Carl Jung", and "Carpe Diem" naturally in Turkish
 * (e.g., preventing Turkish letter-to-sound rules from reading "Seneca" as "Seneja").
 */

export type SpeechLanguage = 'tr' | 'en' | 'bilingual';

interface PronunciationRule {
  pattern: string;
  spoken: string;
}

/**
 * Ordered longest-first so multi-word names ("Marcus Aurelius", "Albert Camus",
 * "Carpe Diem", "Ichigo Ichie") match before single-word fallbacks.
 */
const TURKISH_FOREIGN_PRONUNCIATION_RULES: PronunciationRule[] = [
  // Multi-word philosophers, thinkers, authors & concepts
  {pattern: 'Marcus Aurelius', spoken: 'Markus Aurelius'},
  {pattern: 'Albert Camus', spoken: 'Alber Kamü'},
  {pattern: 'Friedrich Nietzsche', spoken: 'Fridrih Niçe'},
  {pattern: 'Arthur Schopenhauer', spoken: 'Artur Şopenhauer'},
  {pattern: 'René Descartes', spoken: 'Röne Dekart'},
  {pattern: 'Rene Descartes', spoken: 'Röne Dekart'},
  {pattern: 'Jean-Paul Sartre', spoken: 'Jan Pol Sartr'},
  {pattern: 'Jean Paul Sartre', spoken: 'Jan Pol Sartr'},
  {pattern: 'Jean-Jacques Rousseau', spoken: 'Jan Jak Ruso'},
  {pattern: 'Jean Jacques Rousseau', spoken: 'Jan Jak Ruso'},
  {pattern: 'Søren Kierkegaard', spoken: 'Sören Kiyerkegor'},
  {pattern: 'Soren Kierkegaard', spoken: 'Sören Kiyerkegor'},
  {pattern: 'Michel de Montaigne', spoken: 'Mişel dö Monteyn'},
  {pattern: 'Simone de Beauvoir', spoken: 'Simon dö Bovuar'},
  {pattern: 'Alain de Botton', spoken: 'Alen dö Boton'},
  {pattern: 'Byung-Chul Han', spoken: 'Byung Çul Han'},
  {pattern: 'Byung Chul Han', spoken: 'Byung Çul Han'},
  {pattern: 'Carl Gustav Jung', spoken: 'Karl Gustav Yung'},
  {pattern: 'Carl Jung', spoken: 'Karl Yung'},
  {pattern: 'Sigmund Freud', spoken: 'Zigmund Froyd'},
  {pattern: 'Martin Heidegger', spoken: 'Martin Haydeger'},
  {pattern: 'Hannah Arendt', spoken: 'Hana Arent'},
  {pattern: 'Stefan Zweig', spoken: 'Ştefan Svayg'},
  {pattern: 'Eckhart Tolle', spoken: 'Ekhart Tole'},
  {pattern: 'Viktor Frankl', spoken: 'Viktor Frankıl'},
  {pattern: 'Erich Fromm', spoken: 'Erih From'},
  {pattern: 'Oscar Wilde', spoken: 'Oskar Vayld'},
  {pattern: 'Virginia Woolf', spoken: 'Vircinya Vulf'},
  {pattern: 'George Orwell', spoken: 'Corc Orvel'},
  {pattern: 'Aldous Huxley', spoken: 'Oldıs Haksli'},
  {pattern: 'Hermann Hesse', spoken: 'Herman Hesse'},
  {pattern: 'Carl Sagan', spoken: 'Karl Seygın'},
  {pattern: 'Richard Feynman', spoken: 'Riçırd Faynmın'},
  {pattern: 'Alan Watts', spoken: 'Elın Vats'},
  {pattern: 'Jordan Peterson', spoken: 'Cordın Pitırsın'},
  {pattern: 'Andrew Huberman', spoken: 'Endrü Hubırmın'},
  {pattern: 'Ryan Holiday', spoken: 'Rayın Holidey'},
  {pattern: 'James Clear', spoken: 'Ceyms Kliır'},
  {pattern: 'Cal Newport', spoken: 'Kel Nüport'},
  {pattern: 'Bruce Lee', spoken: 'Brus Li'},
  {pattern: 'Miyamoto Musashi', spoken: 'Miyamoto Musaşi'},
  {pattern: 'Lao Tzu', spoken: 'Lao Tsu'},
  {pattern: 'Da Vinci', spoken: 'Da Vinçi'},
  {pattern: 'Van Gogh', spoken: 'Van Gog'},
  {pattern: 'Ichigo Ichie', spoken: 'İçigo İçie'},
  {pattern: 'Wabi-Sabi', spoken: 'Vabi Sabi'},
  {pattern: 'Wabi Sabi', spoken: 'Vabi Sabi'},
  {pattern: 'Shinrin-Yoku', spoken: 'Şinrin Yoku'},
  {pattern: 'Carpe Diem', spoken: 'Karpe Diyem'},
  {pattern: 'Cogito ergo sum', spoken: 'Kogito ergo sum'},

  // Single-word classical, philosophical & cultural proper nouns
  {pattern: 'Seneca', spoken: 'Seneka'},
  {pattern: 'Marcus', spoken: 'Markus'},
  {pattern: 'Cicero', spoken: 'Çiçero'},
  {pattern: 'Cato', spoken: 'Kato'},
  {pattern: 'Caesar', spoken: 'Sezar'},
  {pattern: 'Cleopatra', spoken: 'Kleopatra'},
  {pattern: 'Caligula', spoken: 'Kaligula'},
  {pattern: 'Socrates', spoken: 'Sokrates'},
  {pattern: 'Epictetus', spoken: 'Epiktetos'},
  {pattern: 'Epicurus', spoken: 'Epikür'},
  {pattern: 'Heraclitus', spoken: 'Herakleitos'},
  {pattern: 'Diogenes', spoken: 'Diyojenes'},
  {pattern: 'Sisyphus', spoken: 'Sisifos'},
  {pattern: 'Sophocles', spoken: 'Sofokles'},
  {pattern: 'Pythagoras', spoken: 'Pisagor'},
  {pattern: 'Archimedes', spoken: 'Arşimet'},
  {pattern: 'Confucius', spoken: 'Konfüçyüs'},
  {pattern: 'Nietzsche', spoken: 'Niçe'},
  {pattern: 'Schopenhauer', spoken: 'Şopenhauer'},
  {pattern: 'Camus', spoken: 'Kamü'},
  {pattern: 'Descartes', spoken: 'Dekart'},
  {pattern: 'Sartre', spoken: 'Sartr'},
  {pattern: 'Montaigne', spoken: 'Monteyn'},
  {pattern: 'Rousseau', spoken: 'Ruso'},
  {pattern: 'Voltaire', spoken: 'Volter'},
  {pattern: 'Pascal', spoken: 'Paskal'},
  {pattern: 'Machiavelli', spoken: 'Makyavelli'},
  {pattern: 'Kierkegaard', spoken: 'Kiyerkegor'},
  {pattern: 'Heidegger', spoken: 'Haydeger'},
  {pattern: 'Foucault', spoken: 'Fuko'},
  {pattern: 'Deleuze', spoken: 'Dölöz'},
  {pattern: 'Derrida', spoken: 'Derida'},
  {pattern: 'Baudelaire', spoken: 'Bodler'},
  {pattern: 'Borges', spoken: 'Borhes'},
  {pattern: 'Jung', spoken: 'Yung'},
  {pattern: 'Freud', spoken: 'Froyd'},
  {pattern: 'Zweig', spoken: 'Svayg'},
  {pattern: 'Goethe', spoken: 'Göte'},
  {pattern: 'Shakespeare', spoken: 'Şekspir'},
  {pattern: 'Chopin', spoken: 'Şopen'},
  {pattern: 'Beethoven', spoken: 'Bethoven'},
  {pattern: 'Picasso', spoken: 'Pikasso'},
  {pattern: 'Michelangelo', spoken: 'Mikelanjelo'},
  {pattern: 'Copernicus', spoken: 'Kopernik'},
  {pattern: 'Dostoevsky', spoken: 'Dostoyevski'},
  {pattern: 'Chekhov', spoken: 'Çehov'},
  {pattern: 'Turgenev', spoken: 'Turgenyev'},
  {pattern: 'Musashi', spoken: 'Musaşi'},
  {pattern: 'Ikigai', spoken: 'İkigai'},
  {pattern: 'Kaizen', spoken: 'Kayzen'},
  {pattern: 'Stoicism', spoken: 'Stoisizm'},
  {pattern: 'Stoic', spoken: 'Stoik'},
  {pattern: 'Mindfulness', spoken: 'Mayndfulnıs'},
  {pattern: 'Burnout', spoken: 'Börnaut'},
  {pattern: 'Podcast', spoken: 'Podkest'},
  {pattern: 'Reels', spoken: 'Rils'},
  {pattern: 'YouTube', spoken: 'Yutub'},
  {pattern: 'Instagram', spoken: 'İnstagram'},
];

const LETTER_CLASS = 'A-Za-z0-9ÇĞİÖŞÜçğıöşüÂÎÛâîûÉéØø';

interface CompiledRule {
  regex: RegExp;
  spoken: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const COMPILED_TURKISH_RULES: CompiledRule[] =
  TURKISH_FOREIGN_PRONUNCIATION_RULES.map((rule) => ({
    // Match whole word/phrase cleanly, allowing Turkish apostrophe suffixes like Seneca'nın / Seneca’ya
    regex: new RegExp(
      `(?<![${LETTER_CLASS}])${escapeRegExp(rule.pattern)}(?![${LETTER_CLASS}])`,
      'gi',
    ),
    spoken: rule.spoken,
  }));

/**
 * Adapts foreign & proper nouns into natural Turkish phonetics for TTS synthesis
 * while preserving Turkish apostrophe suffixes (e.g., "Seneca'nın" -> "Seneka'nın").
 * Leaves English-mode scripts completely untouched.
 */
export function normalizeSpeechPronunciation(
  rawText: string,
  language: SpeechLanguage = 'tr',
): string {
  const text = String(rawText ?? '').trim();
  if (!text) return '';
  if (language === 'en') {
    return text;
  }

  // Long vowels first ("mesafe" -> "mesâfe"), so the voice stretches them even in typed text
  let normalized = applyTurkishLongVowelMarks(text);
  for (const rule of COMPILED_TURKISH_RULES) {
    normalized = normalized.replace(rule.regex, rule.spoken);
  }
  return normalized;
}

/**
 * Returns true if the spoken text contains any foreign/classical proper noun
 * that benefits from an explicit pronunciation hint (avoiding cluttering pure
 * Turkish emotional lines with unnecessary philosopher examples).
 */
export function containsForeignPronunciationTerm(rawText: string): boolean {
  const text = String(rawText ?? '');
  if (!text) return false;
  return COMPILED_TURKISH_RULES.some((rule) => {
    rule.regex.lastIndex = 0;
    return rule.regex.test(text);
  });
}

/**
 * Concise pronunciation instruction appended to Gemini TTS style metadata so even
 * rare or newly introduced foreign proper nouns are read naturally.
 */
export function buildPronunciationStyleHint(
  language: SpeechLanguage = 'tr',
): string {
  if (language === 'en') {
    return 'Pronounce classical, philosophical, and international proper nouns naturally and accurately.';
  }
  return 'Pronounce foreign proper nouns, philosopher names, and cultural terms naturally and close to their authentic pronunciation within fluent Turkish speech (for example: Seneca as Seneka, Nietzsche as Niçe, Marcus Aurelius as Markus Aurelius, Camus as Kamü, Descartes as Dekart, Jung as Yung).';
}

/**
 * Formats a clean, natural Gemini 2.5 Flash Preview TTS Director Notes + Transcript
 * payload. Uses native inline `[whispering]` cue for Scene 05 closing phrases so
 * Gemini performs a genuine, single-breath human whisper without contradictory
 * "crisp studio diction" overrides.
 */
export function buildGeminiDirectorPrompt(options: {
  textPayload: string;
  style: string;
  language: SpeechLanguage;
  whisperSplit?: {leadText: string; whisperText: string} | null;
}): string {
  const {textPayload, style, language, whisperSplit} = options;
  const langName = language === 'en' ? 'English' : 'Turkish';

  if (whisperSplit && whisperSplit.whisperText) {
    const transcript = whisperSplit.leadText
      ? `${whisperSplit.leadText} [whispering] ${whisperSplit.whisperText}`
      : `[whispering] ${whisperSplit.whisperText}`;
    return [
      '### DIRECTOR NOTES',
      `Language: Natural, authentic ${langName}.`,
      `Voice & Emotion: ${style}`,
      'Delivery: Speak the opening words in your natural, warm human voice. At the [whispering] cue, drop seamlessly in one organic human breath into a genuine, soft, quiet, close-mic breathy whisper for the entire remaining phrase. Never stop abruptly, never exaggerate theatrically, and never read bracketed cues aloud.',
      '',
      '### TRANSCRIPT',
      transcript,
    ].join('\n');
  }

  return [
    '### DIRECTOR NOTES',
    `Language: Natural, authentic ${langName}.`,
    `Voice & Emotion: ${style}`,
    'Delivery: Speak like a real human narrator — natural breathing, authentic rhythm, unforced intonation, and calm pauses at punctuation. Read ONLY the transcript below; never read labels, instructions, or dots aloud.',
    '',
    '### TRANSCRIPT',
    textPayload,
  ].join('\n');
}

export interface FinalWhisperClauseSplit {
  leadText: string;
  whisperText: string;
  focusWord: string;
  splitRatio: number;
}

const TRAILING_PRONOUNS_AND_PARTICLES_TR = new Set([
  'o',
  'bu',
  'şu',
  'sen',
  'ben',
  'biz',
  'siz',
  'artık',
  'bile',
  'işte',
  'zaten',
  'hala',
  'hâlâ',
  'gibi',
  'de',
  'da',
  'ki',
]);

const COMPOUND_AUXILIARY_ROOTS_TR = [
  'olmak',
  'olma',
  'olur',
  'oldu',
  'olmuş',
  'oluyor',
  'olacak',
  'etmek',
  'etme',
  'eder',
  'etti',
  'etmiş',
  'ediyor',
  'edecek',
  'kılmak',
  'kılar',
  'kıldı',
  'kalmak',
  'kaldı',
  'kaldın',
  'kalır',
  'kalıyor',
  'kalmış',
  'kalacak',
  'gelmek',
  'gelir',
  'geldi',
  'gitmek',
  'gider',
  'gitti',
  'durmak',
  'durur',
  'durdu',
  'vermek',
  'verir',
  'verdi',
  'değil',
];

const LIGHT_CLOSING_TAILS_EN = new Set([
  'remains',
  'remained',
  'begins',
  'began',
  'ends',
  'ended',
  'stays',
  'stayed',
  'fades',
  'faded',
  'left',
  'goes',
  'gone',
  'is',
  'was',
  'are',
  'were',
  'be',
  'it',
  'too',
  'now',
  'here',
]);

function stripEdgePunctuation(token: string): string {
  return token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

function normalizeTokenKey(token: string, language: SpeechLanguage): string {
  const bare = stripEdgePunctuation(token);
  return language === 'en' ? bare.toLowerCase() : bare.toLocaleLowerCase('tr-TR');
}

function isSpokenToken(token: string): boolean {
  return stripEdgePunctuation(token).length > 0;
}

function isCompoundAuxiliaryTr(wordKey: string): boolean {
  return COMPOUND_AUXILIARY_ROOTS_TR.some(
    (root) => wordKey === root || wordKey.startsWith(root),
  );
}

function countSpokenWords(segment: string): number {
  return segment
    .split(/\s+/)
    .filter((t) => isSpokenToken(t)).length;
}

/**
 * Splits Scene 05 text into:
 * - `leadText`: the opening part read in a steady, natural speaking voice
 * - `whisperText`: the complete, natural 2–4 word closing phrase read in a soft, organic whisper
 * - `focusWord`: the primary emotional anchor inside `whisperText`
 *
 * Never chops a grammatical phrase in half (e.g. keeps "yok olmaktır o." together
 * instead of isolating only "yok").
 *
 * Examples:
 * - 'sessizce "yok" olmaktır o.' -> leadText: "sessizce", whisperText: "yok olmaktır o."
 * - 'Günün sonunda herkes gitti, sessizce yok olmaktır o.' -> leadText: "Günün sonunda herkes gitti, sessizce", whisperText: "yok olmaktır o."
 * - '... sen sadece bir hiçlikle kaldın.' -> leadText: "... sen sadece bir", whisperText: "hiçlikle kaldın."
 * - '... çünkü vakit, senin uyandığın anda başlar' -> leadText: "... çünkü vakit,", whisperText: "senin uyandığın anda başlar"
 */
export function splitFinalWhisperClause(
  rawText: string,
  language: SpeechLanguage = 'tr',
): FinalWhisperClauseSplit {
  // Remove decorative quotes around single words so TTS flows cleanly without unnatural stops
  const clean = String(rawText ?? '')
    .replace(/[“”"‘’'](?=\p{L}+[“”"‘’'])/gu, '')
    .replace(/(?<=\p{L})[“”"‘’'](?=\s|[.,;:!?]|$)/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) {
    return {leadText: '', whisperText: '', focusWord: '', splitRatio: 0};
  }

  const tokens = clean.split(/\s+/).filter(Boolean);
  const spokenIndices: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (isSpokenToken(tokens[i])) {
      spokenIndices.push(i);
    }
  }

  const buildResult = (
    lead: string,
    whisper: string,
    focusCandidate?: string,
  ): FinalWhisperClauseSplit => {
    const cleanLead = lead.trim();
    const cleanWhisper = whisper.trim();
    const wTokens = cleanWhisper.split(/\s+/).filter((t) => isSpokenToken(t));
    const focus =
      focusCandidate ||
      (wTokens.length > 0 ? stripEdgePunctuation(wTokens[0]) : cleanWhisper);
    if (!cleanLead) {
      return {leadText: '', whisperText: cleanWhisper, focusWord: focus, splitRatio: 0};
    }
    const leadWeight = Math.max(1, cleanLead.replace(/\s+/g, '').length);
    const whisperWeight = Math.max(1, cleanWhisper.replace(/\s+/g, '').length);
    const rawRatio = leadWeight / (leadWeight + whisperWeight);
    const splitRatio = Number(
      Math.max(0.22, Math.min(0.88, rawRatio)).toFixed(3),
    );
    return {
      leadText: cleanLead,
      whisperText: cleanWhisper,
      focusWord: focus,
      splitRatio,
    };
  };

  if (spokenIndices.length <= 2) {
    return buildResult('', clean);
  }

  // Step 1: Check for a strong punctuation boundary leaving a clean 2..4 word closing clause
  // (preferring 2..3 words; accepting 4 words when it's a clean natural clause after punctuation,
  // unless the clause begins with an introductory adverb like "sessizce yok olmaktır o.").
  const punctRe = /(?:\.{3}|…|[,;:—–.!?])(?=\s+\S)/g;
  const boundaries: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = punctRe.exec(clean)) !== null) {
    boundaries.push(match.index + match[0].length);
  }

  const INTRO_ADVERBS_TR = new Set([
    'sessizce',
    'yavaşça',
    'sadece',
    'yalnızca',
    'usulca',
    'derinden',
    'gizlice',
    'aslında',
    'sonunda',
  ]);

  for (let i = boundaries.length - 1; i >= 0; i--) {
    const idx = boundaries[i];
    const head = clean.slice(0, idx).trim();
    const tail = clean.slice(idx).trim();
    const headWords = countSpokenWords(head);
    const tailWords = countSpokenWords(tail);
    if (headWords >= 2 && tailWords >= 2 && tailWords <= 4) {
      const tailTokens = tail.split(/\s+/).filter(Boolean);
      const firstTailKey = normalizeTokenKey(tailTokens[0] ?? '', language);
      // If a 4-word tail starts with a lead-in adverb ("sessizce yok olmaktır o."),
      // keep the adverb in the normal voice so "yok olmaktır o." flows as the whispered ending.
      if (
        language !== 'en' &&
        tailWords === 4 &&
        INTRO_ADVERBS_TR.has(firstTailKey)
      ) {
        return buildResult(
          `${head} ${tailTokens[0]}`,
          tailTokens.slice(1).join(' '),
          stripEdgePunctuation(tailTokens[1] ?? ''),
        );
      }
      return buildResult(head, tail);
    }
  }

  // Step 2: Build a natural, unbroken 2..3 word closing predicate from the end
  let spokenCountForWhisper = 2;
  const lastSpokenPos = spokenIndices.length - 1;
  const lastWordKey = normalizeTokenKey(tokens[spokenIndices[lastSpokenPos]], language);
  const prevWordKey =
    lastSpokenPos >= 1
      ? normalizeTokenKey(tokens[spokenIndices[lastSpokenPos - 1]], language)
      : '';

  if (language === 'en') {
    if (
      spokenIndices.length >= 4 &&
      LIGHT_CLOSING_TAILS_EN.has(lastWordKey) &&
      LIGHT_CLOSING_TAILS_EN.has(prevWordKey)
    ) {
      spokenCountForWhisper = 3;
    }
  } else {
    // e.g. "yok olmaktır o." -> last is pronoun "o", prev is compound auxiliary "olmaktır" -> keep all 3 ("yok olmaktır o.")!
    if (
      spokenIndices.length >= 4 &&
      TRAILING_PRONOUNS_AND_PARTICLES_TR.has(lastWordKey) &&
      isCompoundAuxiliaryTr(prevWordKey)
    ) {
      spokenCountForWhisper = 3;
    } else if (
      spokenIndices.length >= 5 &&
      isCompoundAuxiliaryTr(prevWordKey) &&
      stripEdgePunctuation(tokens[spokenIndices[lastSpokenPos]]).length <= 4
    ) {
      spokenCountForWhisper = 3;
    } else if (
      spokenIndices.length >= 4 &&
      TRAILING_PRONOUNS_AND_PARTICLES_TR.has(lastWordKey) &&
      spokenIndices.length - 3 >= 1
    ) {
      spokenCountForWhisper = 3;
    }
  }

  // Leave at least 1 spoken word in leadText
  const maxWhisperWords = Math.max(2, spokenIndices.length - 1);
  const finalWhisperCount = Math.min(spokenCountForWhisper, maxWhisperWords);
  const cutSpokenStart = spokenIndices.length - finalWhisperCount;
  const cutTokenIndex = spokenIndices[cutSpokenStart];

  const leadText = tokens.slice(0, cutTokenIndex).join(' ').trim();
  const whisperText = tokens.slice(cutTokenIndex).join(' ').trim();
  const focusWord = stripEdgePunctuation(tokens[cutTokenIndex] ?? '');

  return buildResult(leadText, whisperText, focusWord);
}

/**
 * Inserts a natural dramatic breath pause (`... `) right before the final
 * sentence or decisive closing clause so both Gemini TTS and Neural TTS pause
 * briefly before delivering the hushed, heart-piercing ending.
 */
export function prepareFinalWhisperSpeechText(
  rawText: string,
  _language: SpeechLanguage = 'tr',
): string {
  const clean = String(rawText ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  // Already contains an internal ellipsis pause? Preserve it cleanly.
  if (/\S\s*\.\.\.\s*\S/.test(clean)) {
    return clean;
  }

  // Split by explicit sentence boundaries (. ! ?) if the final sentence is standalone
  const sentenceMatch = /^(.+?[.!?])\s+([^.!?]+[.!?]?)$/.exec(clean);
  if (sentenceMatch && sentenceMatch[2].trim().split(/\s+/).length >= 3) {
    return `${sentenceMatch[1].trim()} ... ${sentenceMatch[2].trim()}`;
  }

  // Otherwise split on dramatic mid-sentence pivot (; — – or last comma with a strong ending)
  const pivotMatch = /^(.{16,}?[;—–])\s*(.{10,})$/.exec(clean);
  if (pivotMatch) {
    return `${pivotMatch[1].trim()} ... ${pivotMatch[2].trim()}`;
  }

  const lastCommaIdx = clean.lastIndexOf(',');
  if (lastCommaIdx >= 18 && clean.length - lastCommaIdx >= 18) {
    const head = clean.slice(0, lastCommaIdx + 1).trim();
    const tail = clean.slice(lastCommaIdx + 1).trim();
    if (tail.split(/\s+/).length >= 3) {
      return `${head} ... ${tail}`;
    }
  }

  return `... ${clean}`;
}

/**
 * Generates an intimate, soft-spoken near-whisper style direction for the final
 * scene so the closing words land with sharp emotional contrast and devastation.
 */
export function buildFinalWhisperStylePrompt(
  baseStylePrompt: string,
  language: SpeechLanguage = 'tr',
): string {
  const langLabel = language === 'en' ? 'English' : 'Turkish';
  return [
    baseStylePrompt.trim(),
    `FINAL CLOSING DELIVERY (${langLabel}): Deliver this final scene in one organic, seamless, natural human breath.`,
    'Keep the opening words in your natural, warm speaking voice, then smoothly soften your volume into a tender, natural, quiet half-whisper on the final closing phrase — never forced, theatrical, or hissy.',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Single-breath, natural-flow acting prompt for Gemini TTS so Scene 05 is recorded
 * in ONE unbroken utterance (zero audio splicing!) with a completely organic transition
 * from normal speech (`leadText`) into a warm, intimate, unforced soft whisper on the
 * entire closing phrase (`whisperText`).
 */
export function buildNaturalFlowFinalWhisperPrompt(
  baseStylePrompt: string,
  language: SpeechLanguage = 'tr',
  leadText?: string,
  whisperText?: string,
): string {
  const langLabel = language === 'en' ? 'English' : 'Turkish';
  const cleanLead = leadText?.trim();
  const cleanWhisper = whisperText?.trim();

  if (cleanLead && cleanWhisper) {
    return [
      baseStylePrompt.trim(),
      `SEAMLESS NATURAL WHISPER ENDING (${langLabel}): Speak the entire line in ONE continuous, organic human flow — do NOT stop abruptly, do NOT reset your voice, and do NOT use a harsh, hissy, or theatrical stage whisper.`,
      `Start by reading "${cleanLead}" in your completely natural, steady, warm studio voice.`,
      `Then, without breaking the natural cadence of the sentence, smoothly and gently lower your voice as you deliver the ENTIRE closing phrase "${cleanWhisper}" in a soft, intimate, tender whisper — as if confiding quietly to someone right beside you — keeping every word natural, warm, and crystal-clear to the very last syllable.`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  return [
    baseStylePrompt.trim(),
    `SEAMLESS NATURAL WHISPER ENDING (${langLabel}): Speak this short closing line in a completely natural, warm, soft-spoken intimate whisper — gentle, tender, unhurried, and human, never forced or hissy.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Style prompt strictly for the isolated whispered ending (`whisperText`) when
 * fallback/direct whisper synthesis is explicitly needed.
 */
export function buildPureWhisperTailStylePrompt(
  baseStylePrompt: string,
  language: SpeechLanguage = 'tr',
  focusWord?: string,
): string {
  const langLabel = language === 'en' ? 'English' : 'Turkish';
  const focusClause = focusWord?.trim()
    ? ` Give warm, tender emotional weight to "${focusWord.trim()}" while keeping the entire phrase flowing together naturally.`
    : '';
  return [
    baseStylePrompt.trim(),
    `NATURAL SOFT WHISPER CLOSING PHRASE (${langLabel}): Speak this closing phrase in a gentle, natural, warm, soft-spoken intimate whisper — completely human, fluid, unhurried, never harsh, hissy, or artificial.${focusClause}`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Determines which scenes currently have out-of-date or missing voiceovers
 * compared to the text that was last synthesized for each scene.
 */
export function getStaleVoiceSceneIds(
  scenes: Array<{id: number; voiceover: string}>,
  sceneAudios: Record<number, string>,
  voicedSceneTexts: Record<number, string>,
): number[] {
  const stale: number[] = [];
  for (const scene of scenes) {
    const trimmed = scene.voiceover.trim();
    if (!trimmed) continue;
    const hasAudio = Boolean(sceneAudios[scene.id]);
    const lastVoiced = voicedSceneTexts[scene.id]?.trim();
    if (!hasAudio || (lastVoiced !== undefined && lastVoiced !== trimmed)) {
      stale.push(scene.id);
    }
  }
  return stale;
}
