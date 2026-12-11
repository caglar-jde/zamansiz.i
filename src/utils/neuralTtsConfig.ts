/**
 * Unlimited Free Neural TTS configuration & safe text sanitizer.
 *
 * Uses Microsoft's rock-solid V2 Multilingual Neural male voices
 * (`en-AU-WilliamMultilingualNeural` for crisp punchy Reels energy matching
 * Puck, `en-US-BrianMultilingualNeural` for warm deep storytelling, and
 * `it-IT-GiuseppeMultilingualNeural` for expressive modern cadence) —
 * completely replacing the stiffer legacy `tr-TR-AhmetNeural` voice.
 *
 * Note: V2 MultilingualNeural voices auto-detect Turkish/English from UTF-8 text
 * and require default pitch (`+0Hz`) with `rate` adjustments for zero stream drops.
 */

export type VoiceEngineMode = 'auto' | 'neural_free' | 'gemini_only';

export type ResolvedVoiceEngine = 'gemini' | 'neural_free';

export interface NeuralVoiceProfile {
  voice: string;
  fallbackVoice: string;
  rate: string;
  labelTr: string;
}

const TURKISH_NEURAL_PROFILES: Record<string, NeuralVoiceProfile> = {
  studio_clear: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+2%',
    labelTr: 'William Studio · Net & Duru',
  },
  neural_reels_punchy: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'it-IT-GiuseppeMultilingualNeural',
    rate: '+8%',
    labelTr: 'William Neural · Vurucu Reels',
  },
  neural_deep_story: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-2%',
    labelTr: 'Brian Neural · Derin Hikâyeci',
  },
  punchy_modern: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'it-IT-GiuseppeMultilingualNeural',
    rate: '+9%',
    labelTr: 'William Neural · Vurucu Reels',
  },
  puck: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'it-IT-GiuseppeMultilingualNeural',
    rate: '+6%',
    labelTr: 'William Neural · Akıcı & Net',
  },
  charon: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-4%',
    labelTr: 'Brian Neural · Derin Bariton',
  },
  fenrir: {
    voice: 'it-IT-GiuseppeMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+2%',
    labelTr: 'Giuseppe Neural · Tok Belgesel',
  },
  night_whisper: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-8%',
    labelTr: 'Brian Neural · Gece Monoloğu',
  },
  stoic_firm: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+4%',
    labelTr: 'William Neural · Sert Stoacı',
  },
  poetic_melancholy: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'it-IT-GiuseppeMultilingualNeural',
    rate: '-6%',
    labelTr: 'Brian Neural · Şiirsel İçsel',
  },
  wise_mentor: {
    voice: 'it-IT-GiuseppeMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+0%',
    labelTr: 'Giuseppe Neural · Sakin Bilge',
  },
};

const ENGLISH_NEURAL_PROFILES: Record<string, NeuralVoiceProfile> = {
  studio_clear: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+2%',
    labelTr: 'William Studio · Crystal Clear',
  },
  neural_reels_punchy: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+8%',
    labelTr: 'William Neural · Punchy Reels',
  },
  neural_deep_story: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-3%',
    labelTr: 'Brian Neural · Deep Storyteller',
  },
  punchy_modern: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+9%',
    labelTr: 'William Neural · Punchy Reels',
  },
  puck: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+6%',
    labelTr: 'William Neural · Crisp Storyteller',
  },
  charon: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-4%',
    labelTr: 'Brian Neural · Deep Baritone',
  },
  fenrir: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-1%',
    labelTr: 'Brian Neural · Documentary',
  },
  night_whisper: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-8%',
    labelTr: 'Brian Neural · Late-Night Monologue',
  },
  stoic_firm: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+3%',
    labelTr: 'William Neural · Firm Stoic',
  },
  poetic_melancholy: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-6%',
    labelTr: 'Brian Neural · Poetic Melancholy',
  },
  wise_mentor: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-2%',
    labelTr: 'Brian Neural · Wise Philosopher',
  },
};

const ALLOWED_ENGINES = new Set<VoiceEngineMode>([
  'auto',
  'neural_free',
  'gemini_only',
]);

export function normalizeVoiceEngineMode(raw: unknown): VoiceEngineMode {
  if (typeof raw === 'string' && ALLOWED_ENGINES.has(raw as VoiceEngineMode)) {
    return raw as VoiceEngineMode;
  }
  return 'auto';
}

/**
 * Resolves the Neural TTS voice + backup + rate settings for a narrator preset and language.
 */
export function resolveNeuralVoiceProfile(params: {
  presetId?: string;
  voiceName?: string;
  language?: 'tr' | 'en' | 'bilingual';
  stylePrompt?: string;
}): NeuralVoiceProfile {
  const isEnglish =
    params.language === 'en' ||
    (params.language !== 'tr' &&
      params.language !== 'bilingual' &&
      /natural\s+english/i.test(params.stylePrompt ?? ''));

  const table = isEnglish ? ENGLISH_NEURAL_PROFILES : TURKISH_NEURAL_PROFILES;

  if (params.presetId && table[params.presetId]) {
    return table[params.presetId];
  }

  // Fallback by Gemini base voice name — defaults to studio_clear crystal clarity
  const voiceKey = (params.voiceName ?? '').toLowerCase();
  if (voiceKey === 'kore' || voiceKey === 'zephyr') return table.studio_clear;
  if (voiceKey === 'fenrir') return table.fenrir;
  if (voiceKey === 'charon') return table.charon;
  return table.studio_clear;
}

/**
 * Strips control characters and normalizes user text safely before sending to
 * SSML-backed neural TTS engines (preventing SSML/XML injection).
 */
export function sanitizeNeuralTtsText(raw: string): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, ' ')
    .replace(/&/g, ' ve ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1200);
}

/**
 * Gently slows speaking rate for the final closing punchline so the listener
 * experiences an intimate, quiet, unhurried emotional drop.
 */
export function adjustRateForFinalWhisper(rate: string): string {
  const match = /^([+-]?\d+)%$/.exec((rate ?? '').trim());
  const basePct = match ? Number(match[1]) : 0;
  const slowed = Math.max(-22, Math.min(-8, basePct - 12));
  return `${slowed >= 0 ? '+' : ''}${slowed}%`;
}
