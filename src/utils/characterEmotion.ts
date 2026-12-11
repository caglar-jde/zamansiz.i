/**
 * Reads the feeling of a scene from its narration text (and the scene mood) and turns it
 * into face and body settings for the stick figure, so the character grieves while a sad
 * line is spoken instead of smiling through it.
 *
 * Pure functions only (no canvas), so they are unit-tested.
 */

export type CharacterEmotion =
  | 'sorrow' // hüzün, kayıp, yalnızlık
  | 'anxious' // kaygı, telaş, korku
  | 'defiant' // öfke, isyan, sitem
  | 'reflective' // sorgulama, düşünme
  | 'serene' // kabul, huzur, bırakma
  | 'hopeful'; // umut, ışık, yeniden başlama

export interface EmotionBeat {
  /** where in the sentence (0..1, by characters) a strong word is spoken */
  at: number;
  emotion: CharacterEmotion;
}

export interface SceneEmotion {
  emotion: CharacterEmotion;
  /** 0.35 (faint) .. 1 (strong) */
  intensity: number;
  /** strong words, so the face reacts the moment the narrator says them */
  beats: EmotionBeat[];
  /** last scene: eyes close and the head lowers when the whispered ending starts */
  isFinalWhisper: boolean;
}

/** Turkish word stems (lower case, matched at word start) per feeling. */
const LEXICON: Record<CharacterEmotion, string[]> = {
  sorrow: [
    'kayb', 'kaybet', 'yalnız', 'ağla', 'gözyaş', 'hüzün', 'hüzn', 'acı', 'kırıl', 'kırık',
    'öl', 'gitti', 'gidiş', 'gidenler', 'özle', 'özlem', 'boşluk', 'yitir', 'yas', 'keder',
    'veda', 'vedâ', 'elveda', 'elvedâ', 'hasret', 'sızı', 'yara', 'yorgun', 'tükendi', 'tüken',
    'unutul', 'terk', 'soğuk', 'mesafe', 'mesâfe', 'geç kal', 'pişman', 'eksik', 'karanlık',
    'sessizce', 'cenaze', 'mezar', 'kırgın', 'hayal kırıklığı', 'dokunama', 'bekle',
  ],
  anxious: [
    'kork', 'kaygı', 'endişe', 'panik', 'telaş', 'yetiş', 'yetişeme', 'kaç', 'koş', 'nefes',
    'boğul', 'sıkış', 'baskı', 'tehlike', 'titre', 'gergin', 'huzursuz', 'uykusuz', 'saat',
    'zaman daral', 'acele', 'kontrol',
  ],
  defiant: [
    'öfke', 'isyan', 'yeter', 'haksız', 'kızgın', 'nefret', 'bağır', 'sitem', 'ihanet',
    'yalan', 'hesap', 'savaş', 'direnc', 'diren', 'kır şu', 'reddet', 'asla',
  ],
  reflective: [
    'neden', 'niçin', 'nasıl', 'belki', 'sor', 'düşün', 'acaba', 'anla', 'merak', 'bil',
    'hatırla', 'ayna', 'kim', 'ne zaman', 'gerçek', 'anlam', 'mânâ', 'mana', 'hakikat',
  ],
  serene: [
    'huzur', 'kabul', 'bırak', 'sakin', 'dingin', 'şükür', 'teslim', 'affet', 'sükût',
    'sükûnet', 'sessizlik', 'akış', 'yavaş', 'nefes al', 'dinlen', 'olduğu gibi',
  ],
  hopeful: [
    'umut', 'ışık', 'yeniden', 'başla', 'iyileş', 'güzel', 'değer', 'sevgi', 'sev', 'filiz',
    'çiçek', 'doğ', 'şafak', 'güneş', 'altın', 'onar', 'kavuş', 'mutlu', 'gülümse', 'özgür',
    'cesaret', 'güç',
  ],
};

const MOOD_FALLBACK: Record<string, CharacterEmotion> = {
  melancholic: 'sorrow',
  tense: 'anxious',
  luminous: 'hopeful',
  quiet: 'reflective',
};

const LETTERS = 'a-zçğıöşüâîû';

function normalize(text: string): string {
  return String(text ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/\s+/g, ' ');
}

function findStemPositions(lower: string, stem: string): number[] {
  const out: number[] = [];
  const re = new RegExp(`(?<![${LETTERS}])${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(lower)) !== null) out.push(m.index);
  return out;
}

/**
 * Works out the main feeling of one scene. Words decide first; the scene mood breaks ties
 * and is the fallback when the text has no clear feeling words.
 */
export function inferSceneEmotion(input: {
  text: string;
  mood?: string;
  isFinalScene?: boolean;
}): SceneEmotion {
  const lower = normalize(input.text);
  const len = Math.max(1, lower.length);
  const scores: Record<CharacterEmotion, number> = {
    sorrow: 0,
    anxious: 0,
    defiant: 0,
    reflective: 0,
    serene: 0,
    hopeful: 0,
  };
  const beats: EmotionBeat[] = [];

  for (const emotion of Object.keys(LEXICON) as CharacterEmotion[]) {
    for (const stem of LEXICON[emotion]) {
      for (const pos of findStemPositions(lower, stem)) {
        scores[emotion] += stem.length >= 5 ? 1.2 : 1;
        if (emotion !== 'reflective') beats.push({at: pos / len, emotion});
      }
    }
  }
  // A question is a thought, not a feeling: count it lightly
  if (lower.includes('?')) scores.reflective += 0.8;
  // Negation softens hope ("umut yok", "ışık kalmadı")
  if (new RegExp(`(?<![${LETTERS}])(yok|kalmadı|değil|olmadı|bitti)(?![${LETTERS}])`).test(lower)) {
    scores.sorrow += scores.hopeful * 0.6 + 0.3;
    scores.hopeful *= 0.4;
  }

  const fallback = MOOD_FALLBACK[input.mood ?? ''] ?? 'reflective';
  scores[fallback] += 0.6;

  let best: CharacterEmotion = fallback;
  for (const e of Object.keys(scores) as CharacterEmotion[]) {
    if (scores[e] > scores[best]) best = e;
  }
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  const dominance = total > 0 ? scores[best] / total : 0.5;
  const intensity = Math.max(0.35, Math.min(1, 0.3 + scores[best] * 0.22 + dominance * 0.25));

  beats.sort((a, b) => a.at - b.at);
  return {
    emotion: best,
    intensity: Number(intensity.toFixed(2)),
    beats: beats.slice(0, 6),
    isFinalWhisper: Boolean(input.isFinalScene),
  };
}

export interface FaceParams {
  /** -1 deep frown .. 0 flat .. +1 soft smile */
  mouthCurve: number;
  /** 0 closed .. 1 slightly open (gasp / speechless) */
  mouthOpen: number;
  /** eyebrow inner-end lift: + sad/worried (inner ends up), - angry (inner ends down) */
  browInnerLift: number;
  /** both brows up (surprise/worry) */
  browRaise: number;
  /** 0 shut .. 1 open */
  eyeOpen: number;
  /** extra gaze in px: + down, - up */
  gazeY: number;
  /** head rotation added to the pose (radians, + = toward the right shoulder) */
  headTilt: number;
  /** head sinks this many px (sorrow) or lifts (negative, hope) */
  headDrop: number;
  /** breathing speed multiplier and size */
  breathRate: number;
  breathDepth: number;
  /** small trembling (anxiety) in px */
  tremble: number;
  /** 0..1 how visible a tear is */
  tear: number;
}

const BASE: Record<CharacterEmotion, FaceParams> = {
  sorrow: {
    mouthCurve: -0.75, mouthOpen: 0, browInnerLift: 0.9, browRaise: 0.1, eyeOpen: 0.55,
    gazeY: 2.4, headTilt: 0.12, headDrop: 7, breathRate: 0.7, breathDepth: 1.25, tremble: 0, tear: 0.8,
  },
  anxious: {
    mouthCurve: -0.35, mouthOpen: 0.35, browInnerLift: 0.65, browRaise: 0.7, eyeOpen: 1,
    gazeY: -0.4, headTilt: -0.05, headDrop: 2, breathRate: 1.9, breathDepth: 0.8, tremble: 0.9, tear: 0,
  },
  defiant: {
    mouthCurve: -0.55, mouthOpen: 0.1, browInnerLift: -0.9, browRaise: -0.2, eyeOpen: 0.7,
    gazeY: -0.6, headTilt: -0.04, headDrop: -2, breathRate: 1.35, breathDepth: 1.1, tremble: 0.25, tear: 0,
  },
  reflective: {
    mouthCurve: -0.08, mouthOpen: 0, browInnerLift: 0.25, browRaise: 0.15, eyeOpen: 0.8,
    gazeY: 0.6, headTilt: 0.09, headDrop: 2, breathRate: 0.9, breathDepth: 1, tremble: 0, tear: 0,
  },
  serene: {
    mouthCurve: 0.35, mouthOpen: 0, browInnerLift: 0.05, browRaise: 0, eyeOpen: 0.45,
    gazeY: 0.8, headTilt: 0.05, headDrop: 0, breathRate: 0.6, breathDepth: 1.35, tremble: 0, tear: 0,
  },
  hopeful: {
    mouthCurve: 0.6, mouthOpen: 0.05, browInnerLift: 0.15, browRaise: 0.35, eyeOpen: 0.95,
    gazeY: -2, headTilt: -0.06, headDrop: -4, breathRate: 1, breathDepth: 1.1, tremble: 0, tear: 0,
  },
};

const NEUTRAL: FaceParams = {
  mouthCurve: 0, mouthOpen: 0, browInnerLift: 0, browRaise: 0, eyeOpen: 0.85,
  gazeY: 0, headTilt: 0, headDrop: 0, breathRate: 1, breathDepth: 1, tremble: 0, tear: 0,
};

function mix(a: FaceParams, b: FaceParams, t: number): FaceParams {
  const out = {...a};
  for (const k of Object.keys(a) as Array<keyof FaceParams>) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

const smooth = (x: number) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

/**
 * Face/body settings at a moment of the scene. `progress` is how far the narration is
 * (0..1): the feeling settles in over the first moments, swells for a beat when a strong
 * word is spoken, and in the final scene the eyes close as the whisper begins.
 */
export function getFaceParams(state: SceneEmotion, progress: number, timeSec = 0): FaceParams {
  const p = Math.max(0, Math.min(1, progress));
  const settle = smooth(p / 0.25);
  // keep some headroom so a spoken strong word can still deepen the expression
  let face = mix(NEUTRAL, BASE[state.emotion], state.intensity * 0.85 * (0.55 + 0.45 * settle));

  // A strong word: the face reacts for about a tenth of the line, then eases back
  for (const beat of state.beats) {
    const d = p - beat.at;
    if (d < -0.02 || d > 0.16) continue;
    const swell = Math.sin(smooth((d + 0.02) / 0.18) * Math.PI) * 0.45;
    face = mix(face, mix(NEUTRAL, BASE[beat.emotion], 1.3), swell);
  }

  // Final whispered line: the head lowers and the eyes slowly close
  if (state.isFinalWhisper) {
    const hush = smooth((p - 0.62) / 0.3);
    face = {
      ...face,
      eyeOpen: face.eyeOpen * (1 - 0.85 * hush),
      headDrop: face.headDrop + 5 * hush,
      gazeY: face.gazeY + 1.5 * hush,
      breathRate: face.breathRate * (1 - 0.35 * hush),
      mouthOpen: face.mouthOpen * (1 - hush),
      tremble: face.tremble * (1 - hush),
    };
  }

  // Tears only for real sorrow, and they come late in the line
  face.tear = state.emotion === 'sorrow' && state.intensity >= 0.6 ? face.tear * smooth((p - 0.35) / 0.3) : 0;
  // tiny life: anxious eyes dart a little
  if (face.tremble > 0.3) face.gazeY += Math.sin(timeSec * 9.3) * 0.3;
  return face;
}
