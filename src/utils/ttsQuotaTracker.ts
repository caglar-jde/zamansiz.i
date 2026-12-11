/**
 * Persistent daily Gemini TTS quota tracker & topic-aware voice preview resolver.
 *
 * Tracks daily Gemini Studio TTS requests per model (default Free Tier cap: 10/day
 * on `gemini-3.1-flash-tts-preview`), persists counts cleanly across restarts,
 * auto-syncs exact limits & reset timestamps from Google 429 PerDay errors,
 * and formats the `Gemini Kota: 7` (remaining) readout.
 */

export interface TtsModelQuotaRecord {
  used: number;
  dailyLimit: number;
  resetAtMs: number | null;
}

export interface PersistedTtsQuotaState {
  dayKey: string; // YYYY-MM-DD in America/Los_Angeles (Gemini Free Tier daily reset timezone)
  primaryModel: string;
  models: Record<string, TtsModelQuotaRecord>;
}

export interface TtsQuotaSnapshot {
  modelName: string;
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  /** Remaining quota, e.g. "Gemini Kota: 7" */
  formattedBadge: string;
  resetAtIso: string | null;
  isExhausted: boolean;
  /** Short fingerprint of the API key this count belongs to (never the key itself) */
  keyId?: string;
}

export const PRIMARY_GEMINI_TTS_MODEL = 'gemini-3.1-flash-tts-preview';
export const DEFAULT_FREE_TIER_DAILY_TTS_LIMIT = 10;

/**
 * Computes YYYY-MM-DD in America/Los_Angeles (Pacific Time, where Google AI Studio
 * resets daily Free Tier quotas at midnight PT).
 */
export function getPacificDayKey(nowMs = Date.now()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(nowMs));
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return new Date(nowMs).toISOString().slice(0, 10);
  }
}

/**
 * Formats the remaining daily quota, e.g. 7 left → `Gemini Kota: 7`.
 */
export function formatRemainingQuota(remainingToday: number): string {
  return `Gemini Kota: ${Math.max(0, Math.floor(remainingToday))}`;
}

/**
 * Extracts exact daily limit and reset timestamp from a Gemini 429 PerDay error message.
 */
export function parseDailyQuotaErrorDetails(
  errorMessage: string,
  nowMs = Date.now(),
): {dailyLimit: number; resetAtMs: number | null} {
  const msg = String(errorMessage ?? '');

  let dailyLimit = DEFAULT_FREE_TIER_DAILY_TTS_LIMIT;
  const limitMatch =
    /limit:\s*(\d+)\b/i.exec(msg) ?? /"quotaValue"\s*:\s*"(\d+)"/i.exec(msg);
  if (limitMatch) {
    const parsed = Number(limitMatch[1]);
    if (Number.isFinite(parsed) && parsed >= 0) {
      dailyLimit = parsed;
    }
  }

  let resetAtMs: number | null = null;
  const retrySecMatch = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i.exec(msg);
  if (retrySecMatch) {
    const sec = Number(retrySecMatch[1]);
    if (Number.isFinite(sec) && sec > 60) {
      resetAtMs = nowMs + Math.round(sec * 1000);
    }
  } else {
    const hmsMatch = /retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i.exec(msg);
    if (hmsMatch && (hmsMatch[1] || hmsMatch[2])) {
      const hours = Number(hmsMatch[1] ?? 0);
      const mins = Number(hmsMatch[2] ?? 0);
      const secs = Number(hmsMatch[3] ?? 0);
      const totalSec = hours * 3600 + mins * 60 + secs;
      if (totalSec > 60) {
        resetAtMs = nowMs + Math.round(totalSec * 1000);
      }
    }
  }

  return {dailyLimit, resetAtMs};
}

export function createEmptyQuotaState(
  nowMs = Date.now(),
  primaryModel = PRIMARY_GEMINI_TTS_MODEL,
): PersistedTtsQuotaState {
  return {
    dayKey: getPacificDayKey(nowMs),
    primaryModel,
    models: {
      [primaryModel]: {
        used: 0,
        dailyLimit: DEFAULT_FREE_TIER_DAILY_TTS_LIMIT,
        resetAtMs: null,
      },
    },
  };
}

/**
 * Ensures state rolls over cleanly to zero when a new Pacific day begins or `resetAtMs` passes.
 */
export function normalizeQuotaStateForNow(
  state: PersistedTtsQuotaState | null | undefined,
  nowMs = Date.now(),
  primaryModel = PRIMARY_GEMINI_TTS_MODEL,
): PersistedTtsQuotaState {
  const currentDay = getPacificDayKey(nowMs);
  if (!state || state.dayKey !== currentDay || typeof state.models !== 'object') {
    return createEmptyQuotaState(nowMs, primaryModel);
  }

  const nextModels: Record<string, TtsModelQuotaRecord> = {};
  for (const [model, rec] of Object.entries(state.models)) {
    if (!rec) continue;
    if (rec.resetAtMs !== null && nowMs >= rec.resetAtMs) {
      nextModels[model] = {
        used: 0,
        dailyLimit: rec.dailyLimit || DEFAULT_FREE_TIER_DAILY_TTS_LIMIT,
        resetAtMs: null,
      };
    } else {
      nextModels[model] = {
        used: Math.max(0, Math.floor(rec.used || 0)),
        dailyLimit: Math.max(0, Math.floor(rec.dailyLimit ?? DEFAULT_FREE_TIER_DAILY_TTS_LIMIT)),
        resetAtMs: rec.resetAtMs ?? null,
      };
    }
  }

  if (!nextModels[primaryModel]) {
    nextModels[primaryModel] = {
      used: 0,
      dailyLimit: DEFAULT_FREE_TIER_DAILY_TTS_LIMIT,
      resetAtMs: null,
    };
  }

  return {
    dayKey: currentDay,
    primaryModel,
    models: nextModels,
  };
}

export function applyGeminiTtsSuccessToState(
  state: PersistedTtsQuotaState,
  modelName: string,
  nowMs = Date.now(),
): PersistedTtsQuotaState {
  const normalized = normalizeQuotaStateForNow(state, nowMs, state.primaryModel);
  const existing = normalized.models[modelName] ?? {
    used: 0,
    dailyLimit: DEFAULT_FREE_TIER_DAILY_TTS_LIMIT,
    resetAtMs: null,
  };
  const nextUsed = existing.used + 1;
  // If a paid/billing API key succeeds beyond Free Tier 10/day, lift the displayed cap naturally
  const nextLimit =
    nextUsed > existing.dailyLimit && existing.dailyLimit > 0
      ? Math.max(nextUsed, existing.dailyLimit)
      : existing.dailyLimit;

  return {
    ...normalized,
    models: {
      ...normalized.models,
      [modelName]: {
        used: nextUsed,
        dailyLimit: nextLimit,
        resetAtMs: null,
      },
    },
  };
}

export function applyGeminiTtsExhaustedToState(
  state: PersistedTtsQuotaState,
  modelName: string,
  errorMessage: string,
  nowMs = Date.now(),
): PersistedTtsQuotaState {
  const normalized = normalizeQuotaStateForNow(state, nowMs, state.primaryModel);
  const {dailyLimit, resetAtMs} = parseDailyQuotaErrorDetails(errorMessage, nowMs);
  const existing = normalized.models[modelName];
  const effectiveLimit =
    dailyLimit > 0
      ? dailyLimit
      : existing?.dailyLimit || DEFAULT_FREE_TIER_DAILY_TTS_LIMIT;

  return {
    ...normalized,
    models: {
      ...normalized.models,
      [modelName]: {
        used: Math.max(existing?.used ?? 0, effectiveLimit),
        dailyLimit: effectiveLimit,
        resetAtMs: resetAtMs ?? existing?.resetAtMs ?? null,
      },
    },
  };
}

export function computeTtsQuotaSnapshot(
  state: PersistedTtsQuotaState,
  nowMs = Date.now(),
): TtsQuotaSnapshot {
  const normalized = normalizeQuotaStateForNow(state, nowMs, state.primaryModel);
  const modelName = normalized.primaryModel || PRIMARY_GEMINI_TTS_MODEL;
  const rec = normalized.models[modelName] ?? {
    used: 0,
    dailyLimit: DEFAULT_FREE_TIER_DAILY_TTS_LIMIT,
    resetAtMs: null,
  };

  const dailyLimit = Math.max(0, rec.dailyLimit);
  const usedToday = Math.max(0, rec.used);
  const remainingToday = Math.max(0, dailyLimit - usedToday);

  return {
    modelName,
    dailyLimit,
    usedToday,
    remainingToday,
    formattedBadge: formatRemainingQuota(remainingToday),
    resetAtIso: rec.resetAtMs ? new Date(rec.resetAtMs).toISOString() : null,
    isExhausted: remainingToday === 0 && dailyLimit > 0,
  };
}

export interface TopicPreviewSampleResult {
  text: string;
  source: 'scene1' | 'topic' | 'preset';
  sceneNumber?: number;
}

/**
 * Resolves the exact narration text to read during Step 3 "Seslendirmeni Dinle"
 * so it previews the user's ACTUAL generated/active scenario (Sahne 01) rather
 * than a generic unrelated quote — AND automatically warms the server cache for
 * Sahne 01 so zero duplicate quota is wasted when clicking "Proje Oluştur".
 */
export function resolveTopicPreviewSample(options: {
  scenes: Array<{id: number; voiceover?: string; caption?: string}>;
  topicInput?: string;
  fallbackSampleText: string;
  fallbackSampleTextEn: string;
  languageMode: 'tr' | 'en' | 'bilingual';
}): TopicPreviewSampleResult {
  const {
    scenes,
    topicInput,
    fallbackSampleText,
    fallbackSampleTextEn,
    languageMode,
  } = options;

  const firstScene = scenes[0];
  const firstSceneText = (
    firstScene?.voiceover?.trim() ||
    firstScene?.caption?.trim() ||
    ''
  ).trim();

  if (firstSceneText.length >= 12) {
    return {
      text: firstSceneText,
      source: 'scene1',
      sceneNumber: firstScene?.id ?? 1,
    };
  }

  const cleanTopic = (topicInput ?? '').trim();
  if (cleanTopic.length >= 8) {
    return {
      text:
        languageMode === 'en'
          ? `${cleanTopic}. Sometimes the quietest truth waits right beneath the surface.`
          : `${cleanTopic}. Bazen en derin hakikat, tam da sessizliğin içinde saklıdır.`,
      source: 'topic',
    };
  }

  return {
    text: languageMode === 'en' ? fallbackSampleTextEn : fallbackSampleText,
    source: 'preset',
  };
}

export const TTS_QUOTA_STORAGE_KEY = 'zamansiz_tts_quota_v1';

export interface StoredTtsQuotaRecord {
  dayKey: string;
  snapshot: TtsQuotaSnapshot;
}

/**
 * Merges a server quota snapshot with a browser-persisted snapshot for the same
 * Pacific day so container cold-starts never falsely reset `usedToday` back to 00
 * before the user clicks voiceover, while still resetting automatically when the
 * Pacific day rolls over or `resetAtIso` expires.
 */
export function mergeTtsQuotaSnapshots(
  serverSnap: TtsQuotaSnapshot | null | undefined,
  localRecord: StoredTtsQuotaRecord | null | undefined,
  nowMs = Date.now(),
): TtsQuotaSnapshot {
  const currentDay = getPacificDayKey(nowMs);
  const localValid =
    localRecord &&
    localRecord.dayKey === currentDay &&
    localRecord.snapshot &&
    (!localRecord.snapshot.resetAtIso ||
      nowMs < Date.parse(localRecord.snapshot.resetAtIso))
      ? localRecord.snapshot
      : null;

  if (!serverSnap) {
    return (
      localValid ?? computeTtsQuotaSnapshot(createEmptyQuotaState(nowMs), nowMs)
    );
  }

  if (!localValid) {
    return serverSnap;
  }

  if (serverSnap.modelName !== localValid.modelName) {
    return serverSnap;
  }

  // A different API key has its own quota: never carry the old key's count over
  if (serverSnap.keyId && serverSnap.keyId !== localValid.keyId) {
    return serverSnap;
  }

  const dailyLimit = Math.max(serverSnap.dailyLimit, localValid.dailyLimit);
  const usedToday = Math.max(serverSnap.usedToday, localValid.usedToday);
  const remainingToday = Math.max(0, dailyLimit - usedToday);
  const isExhausted =
    (remainingToday === 0 && dailyLimit > 0) ||
    serverSnap.isExhausted ||
    localValid.isExhausted;
  const resetAtIso = serverSnap.resetAtIso ?? localValid.resetAtIso ?? null;

  return {
    modelName: serverSnap.modelName,
    dailyLimit,
    usedToday,
    remainingToday: isExhausted ? 0 : remainingToday,
    formattedBadge: formatRemainingQuota(isExhausted ? 0 : remainingToday),
    resetAtIso,
    isExhausted,
    keyId: serverSnap.keyId,
  };
}

/**
 * Formats remaining time until quota reset in concise Turkish (e.g., "18 sa 45 dk").
 */
export function formatQuotaResetCountdownTr(
  resetAtIso: string | null | undefined,
  nowMs = Date.now(),
): string | null {
  if (!resetAtIso) return null;
  const resetMs = Date.parse(resetAtIso);
  if (!Number.isFinite(resetMs) || resetMs <= nowMs) return null;

  const totalMinutes = Math.max(1, Math.ceil((resetMs - nowMs) / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  if (hours > 0 && mins > 0) return `${hours} sa ${mins} dk`;
  if (hours > 0) return `${hours} sa`;
  return `${mins} dk`;
}

export interface VoiceoverQuotaEstimate {
  minCost: number;
  maxCost: number;
  willSpendQuota: boolean;
  costLabel: string;
}

/**
 * Computes the expected Gemini TTS quota usage for an action BEFORE the user
 * triggers voiceover generation.
 */
export function estimateVoiceoverQuotaCost(options: {
  action: 'preview' | 'build' | 'scenes';
  engineMode?: 'auto' | 'neural_free' | 'elevenlabs';
  isCachedLocally?: boolean;
  sceneCount?: number;
  whisperFinalScene?: boolean;
}): VoiceoverQuotaEstimate {
  const {
    action,
    engineMode = 'auto',
    isCachedLocally = false,
    sceneCount = 5,
    whisperFinalScene = true,
  } = options;

  if (engineMode === 'elevenlabs') {
    return {
      minCost: 0,
      maxCost: 0,
      willSpendQuota: false,
      costLabel: '0 Gemini kotası (ElevenLabs kredisi kullanılır)',
    };
  }

  if (engineMode === 'neural_free') {
    return {
      minCost: 0,
      maxCost: 0,
      willSpendQuota: false,
      costLabel: '0 kota (Kotasız ses)',
    };
  }

  if (isCachedLocally) {
    return {
      minCost: 0,
      maxCost: 0,
      willSpendQuota: false,
      costLabel: '0 kota (önbellekten hazır)',
    };
  }

  if (action === 'preview') {
    return {
      minCost: 1,
      maxCost: 1,
      willSpendQuota: true,
      costLabel: '1 kota (bu ses kalıcı kaydedilir, sonraki dinlemeler bedava)',
    };
  }

  const count = Math.max(1, Math.floor(sceneCount));
  if (count === 1) {
    return {
      minCost: 1,
      maxCost: 1,
      willSpendQuota: true,
      costLabel: '1 kota',
    };
  }

  // Batched generation uses 1 request for regular scenes + 1 request for whisper final scene
  const minCost = whisperFinalScene ? 2 : 1;
  const maxCost = Math.min(count, whisperFinalScene ? 2 : 1);
  return {
    minCost,
    maxCost,
    willSpendQuota: true,
    costLabel:
      minCost === maxCost
        ? `${minCost} kota (${count} sahne toplu)`
        : `${minCost}–${maxCost} kota (${count} sahne)`,
  };
}

