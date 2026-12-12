/**
 * ElevenLabs text-to-speech helpers (pure, no network): voice table, request text
 * with the native whisper tag, credit estimate and Turkish error messages.
 */

/** Eleven v4 follows inline audio tags such as [whispers] (v3 ignored them in Turkish tests). */
export const ELEVENLABS_MODEL_ID = 'eleven_v4';
export const ELEVENLABS_OUTPUT_FORMAT = 'mp3_44100_128';

/**
 * Higher stability prevents English-trained premade voices (like Adam) from
 * randomly drawling or over-stretching Turkish vowels (e.g. "Aynaya" -> "Aynaaaya"),
 * while keeping [whispers] tags and natural cadence intact.
 */
export const ELEVENLABS_VOICE_SETTINGS = {
  stability: 0.8,
  similarity_boost: 0.75,
} as const;

export function resolveElevenLabsLanguageCode(
  language?: 'tr' | 'en' | 'bilingual',
): 'tr' | 'en' {
  return language === 'en' ? 'en' : 'tr';
}

export interface ElevenLabsVoice {
  voiceId: string;
  name: string;
}

/**
 * Only ElevenLabs' own premade voices: the free plan refuses library voices over the API.
 * All male, as the channel uses male narrators only.
 */
export const ELEVENLABS_VOICES: Record<string, ElevenLabsVoice> = {
  eleven_george: {voiceId: 'JBFqnCBsd6RMkjVDRZzb', name: 'George'},
  eleven_adam: {voiceId: 'pNInz6obpgDQGcFmaJgB', name: 'Adam'},
};

export const DEFAULT_ELEVENLABS_PRESET_ID = 'eleven_george';

export function resolveElevenLabsVoice(presetId?: string): ElevenLabsVoice {
  return (
    (presetId && ELEVENLABS_VOICES[presetId]) ||
    ELEVENLABS_VOICES[DEFAULT_ELEVENLABS_PRESET_ID]
  );
}

/**
 * Text sent to ElevenLabs for one scene. For the final punch the closing clause gets the
 * native [whispers] tag, so the model itself turns the end of the sentence into a whisper.
 */
export function buildElevenLabsSceneText(
  text: string,
  whisperSplit?: {leadText: string; whisperText: string} | null,
): string {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!whisperSplit || !whisperSplit.whisperText.trim()) return clean;
  const lead = whisperSplit.leadText.trim();
  const whisper = whisperSplit.whisperText.trim();
  return lead ? `${lead} [whispers] ${whisper}` : `[whispers] ${whisper}`;
}

/** Credits are charged per spoken character; [tags] were not charged in tests. */
export function estimateElevenLabsCredits(texts: string[]): number {
  return texts.reduce(
    (sum, t) =>
      sum +
      String(t ?? '')
        .replace(/\[[^\]]*\]/g, '')
        .replace(/\s+/g, ' ')
        .trim().length,
    0,
  );
}

export function formatElevenLabsCredits(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('tr-TR');
}

/** Turns an ElevenLabs error reply into a short Turkish message for the user. */
export function describeElevenLabsError(status: number, bodyText: string): string {
  let code = '';
  try {
    const parsed = JSON.parse(bodyText) as {
      detail?: {status?: string; code?: string; type?: string} | string;
    };
    if (parsed.detail && typeof parsed.detail === 'object') {
      code = String(parsed.detail.code || parsed.detail.status || parsed.detail.type || '');
    }
  } catch {
    // not JSON
  }
  const c = code.toLowerCase();
  if (c.includes('quota_exceeded') || c.includes('insufficient') || c.includes('credit')) {
    return 'ElevenLabs kredin bu ay için bitti. Kotasız sesle devam edebilir ya da ayın yenilenmesini bekleyebilirsin.';
  }
  if (c.includes('paid_plan_required') || status === 402) {
    return 'Bu ElevenLabs sesi ücretsiz planda kullanılamıyor. Listeden başka bir ElevenLabs sesi seç.';
  }
  if (status === 401 || c.includes('invalid_api_key') || c.includes('unauthorized')) {
    return 'ElevenLabs anahtarı geçersiz. .env dosyasındaki ELEVENLABS_API_KEY değerini kontrol et.';
  }
  if (status === 429 || c.includes('too_many') || c.includes('concurrent')) {
    return 'ElevenLabs şu an yoğun. Birkaç saniye sonra tekrar dene.';
  }
  return `ElevenLabs sesi üretemedi (hata ${status}). Biraz sonra tekrar dene.`;
}
