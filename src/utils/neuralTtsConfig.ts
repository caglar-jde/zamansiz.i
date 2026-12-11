/**
 * Unlimited Free Neural TTS configuration & safe text sanitizer.
 *
 * For Turkish scripts (`tr` / `bilingual`), uses EXCLUSIVELY 100% native
 * Istanbul Turkish neural voices (`tr-TR-AhmetNeural` for male and
 * `tr-TR-EmelNeural` for female) — ZERO English or foreign accents.
 *
 * For English scripts (`en`), uses Microsoft's natural conversational US voices
 * (`en-US-AndrewMultilingualNeural`, `en-US-BrianMultilingualNeural`,
 * `en-US-AvaMultilingualNeural`, `en-US-EmmaMultilingualNeural`).
 */

export type VoiceEngineMode = 'auto' | 'neural_free' | 'gemini_only' | 'elevenlabs';

export type ResolvedVoiceEngine = 'gemini' | 'neural_free' | 'elevenlabs';

export interface NeuralVoiceProfile {
  voice: string;
  fallbackVoice: string;
  rate: string;
  labelTr: string;
}

const TURKISH_NEURAL_PROFILES: Record<string, NeuralVoiceProfile> = {
  // 100% Native Istanbul Turkish voices only (zero foreign accent)
  enceladus_intimate: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-4%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  orus_deep: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-6%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  algenib_night: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-8%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  iapetus_modern: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '+2%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  schedar_wise: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-5%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  achird_warm: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '+0%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  aoede_poetic: {
    voice: 'tr-TR-EmelNeural',
    fallbackVoice: 'tr-TR-EmelNeural',
    rate: '-4%',
    labelTr: 'Doğal Türkçe Yedek · Emel',
  },
  sulafat_clear: {
    voice: 'tr-TR-EmelNeural',
    fallbackVoice: 'tr-TR-EmelNeural',
    rate: '-1%',
    labelTr: 'Doğal Türkçe Yedek · Emel',
  },
  neural_native_tr: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-2%',
    labelTr: 'Doğal Türkçe · Ahmet (Sınırsız)',
  },
  neural_native_emel: {
    voice: 'tr-TR-EmelNeural',
    fallbackVoice: 'tr-TR-EmelNeural',
    rate: '-3%',
    labelTr: 'Doğal Türkçe · Emel (Sınırsız)',
  },

  // Free multilingual Microsoft voices that also read Turkish (light accent)
  neural_multi_andrew: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-3%',
    labelTr: 'Çok Dilli · Andrew (Sınırsız)',
  },
  neural_multi_brian: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Brian (Sınırsız)',
  },
  neural_multi_william: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · William (Sınırsız)',
  },
  neural_multi_giuseppe: {
    voice: 'it-IT-GiuseppeMultilingualNeural',
    fallbackVoice: 'it-IT-GiuseppeMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Giuseppe (Sınırsız)',
  },
  neural_multi_ava: {
    voice: 'en-US-AvaMultilingualNeural',
    fallbackVoice: 'en-US-AvaMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Ava (Sınırsız)',
  },
  neural_multi_emma: {
    voice: 'en-US-EmmaMultilingualNeural',
    fallbackVoice: 'en-US-EmmaMultilingualNeural',
    rate: '-3%',
    labelTr: 'Çok Dilli · Emma (Sınırsız)',
  },
  neural_multi_thalita: {
    voice: 'pt-BR-ThalitaMultilingualNeural',
    fallbackVoice: 'pt-BR-ThalitaMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Thalita (Sınırsız)',
  },

  // Backwards-compatible aliases for previously saved projects
  studio_clear: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-2%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  neural_reels_punchy: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '+3%',
    labelTr: 'Doğal Türkçe · Ahmet',
  },
  neural_deep_story: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-6%',
    labelTr: 'Doğal Türkçe · Ahmet',
  },
  punchy_modern: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '+3%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  puck: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '+1%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  charon: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-6%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  fenrir: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-4%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  night_whisper: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-8%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  stoic_firm: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-2%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
  poetic_melancholy: {
    voice: 'tr-TR-EmelNeural',
    fallbackVoice: 'tr-TR-EmelNeural',
    rate: '-4%',
    labelTr: 'Doğal Türkçe Yedek · Emel',
  },
  wise_mentor: {
    voice: 'tr-TR-AhmetNeural',
    fallbackVoice: 'tr-TR-AhmetNeural',
    rate: '-4%',
    labelTr: 'Doğal Türkçe Yedek · Ahmet',
  },
};

const ENGLISH_NEURAL_PROFILES: Record<string, NeuralVoiceProfile> = {
  // Free multilingual voices picked directly by the user
  neural_multi_andrew: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-3%',
    labelTr: 'Çok Dilli · Andrew (Sınırsız)',
  },
  neural_multi_brian: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Brian (Sınırsız)',
  },
  neural_multi_william: {
    voice: 'en-AU-WilliamMultilingualNeural',
    fallbackVoice: 'en-AU-WilliamMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · William (Sınırsız)',
  },
  neural_multi_giuseppe: {
    voice: 'it-IT-GiuseppeMultilingualNeural',
    fallbackVoice: 'it-IT-GiuseppeMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Giuseppe (Sınırsız)',
  },
  neural_multi_ava: {
    voice: 'en-US-AvaMultilingualNeural',
    fallbackVoice: 'en-US-AvaMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Ava (Sınırsız)',
  },
  neural_multi_emma: {
    voice: 'en-US-EmmaMultilingualNeural',
    fallbackVoice: 'en-US-EmmaMultilingualNeural',
    rate: '-3%',
    labelTr: 'Çok Dilli · Emma (Sınırsız)',
  },
  neural_multi_thalita: {
    voice: 'pt-BR-ThalitaMultilingualNeural',
    fallbackVoice: 'pt-BR-ThalitaMultilingualNeural',
    rate: '-2%',
    labelTr: 'Çok Dilli · Thalita (Sınırsız)',
  },
  enceladus_intimate: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '-3%',
    labelTr: 'Andrew Neural · Warm Storyteller',
  },
  orus_deep: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-4%',
    labelTr: 'Brian Neural · Deep & Grounded',
  },
  algenib_night: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-7%',
    labelTr: 'Brian Neural · Late-Night Voice',
  },
  iapetus_modern: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+2%',
    labelTr: 'Andrew Neural · Natural Modern',
  },
  schedar_wise: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '-3%',
    labelTr: 'Andrew Neural · Calm Wise Voice',
  },
  achird_warm: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+0%',
    labelTr: 'Andrew Neural · Warm Conversational',
  },
  aoede_poetic: {
    voice: 'en-US-AvaMultilingualNeural',
    fallbackVoice: 'en-US-EmmaMultilingualNeural',
    rate: '-3%',
    labelTr: 'Ava Neural · Poetic Female',
  },
  sulafat_clear: {
    voice: 'en-US-EmmaMultilingualNeural',
    fallbackVoice: 'en-US-AvaMultilingualNeural',
    rate: '-1%',
    labelTr: 'Emma Neural · Warm & Clear Female',
  },
  neural_native_tr: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '-1%',
    labelTr: 'Andrew Neural · Unlimited',
  },
  neural_native_emel: {
    voice: 'en-US-AvaMultilingualNeural',
    fallbackVoice: 'en-US-EmmaMultilingualNeural',
    rate: '-2%',
    labelTr: 'Ava Neural · Unlimited',
  },
  studio_clear: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '-1%',
    labelTr: 'Andrew Neural · Crystal Clear',
  },
  neural_reels_punchy: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+4%',
    labelTr: 'Andrew Neural · Punchy Reels',
  },
  neural_deep_story: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-4%',
    labelTr: 'Brian Neural · Deep Storyteller',
  },
  punchy_modern: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+4%',
    labelTr: 'Andrew Neural · Punchy Reels',
  },
  puck: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+2%',
    labelTr: 'Andrew Neural · Crisp Storyteller',
  },
  charon: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-5%',
    labelTr: 'Brian Neural · Deep Baritone',
  },
  fenrir: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-2%',
    labelTr: 'Brian Neural · Documentary',
  },
  night_whisper: {
    voice: 'en-US-BrianMultilingualNeural',
    fallbackVoice: 'en-US-AndrewMultilingualNeural',
    rate: '-8%',
    labelTr: 'Brian Neural · Late-Night Monologue',
  },
  stoic_firm: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '+1%',
    labelTr: 'Andrew Neural · Firm Stoic',
  },
  poetic_melancholy: {
    voice: 'en-US-AvaMultilingualNeural',
    fallbackVoice: 'en-US-EmmaMultilingualNeural',
    rate: '-4%',
    labelTr: 'Ava Neural · Poetic Melancholy',
  },
  wise_mentor: {
    voice: 'en-US-AndrewMultilingualNeural',
    fallbackVoice: 'en-US-BrianMultilingualNeural',
    rate: '-3%',
    labelTr: 'Andrew Neural · Wise Philosopher',
  },
};

const ALLOWED_ENGINES = new Set<VoiceEngineMode>([
  'auto',
  'neural_free',
  'gemini_only',
  'elevenlabs',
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

  const voiceKey = (params.voiceName ?? '').toLowerCase();
  if (voiceKey === 'aoede') return table.aoede_poetic;
  if (voiceKey === 'sulafat') return table.sulafat_clear;
  if (voiceKey === 'orus') return table.orus_deep;
  if (voiceKey === 'algenib' || voiceKey === 'charon') return table.algenib_night;
  if (voiceKey === 'iapetus' || voiceKey === 'puck') return table.iapetus_modern;
  if (voiceKey === 'schedar' || voiceKey === 'fenrir') return table.schedar_wise;
  if (voiceKey === 'achird') return table.achird_warm;
  return table.enceladus_intimate;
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
  const slowed = Math.max(-22, Math.min(-9, basePct - 11));
  return `${slowed >= 0 ? '+' : ''}${slowed}%`;
}
