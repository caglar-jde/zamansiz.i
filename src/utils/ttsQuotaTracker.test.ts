import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGeminiTtsExhaustedToState,
  applyGeminiTtsSuccessToState,
  computeTtsQuotaSnapshot,
  createEmptyQuotaState,
  estimateVoiceoverQuotaCost,
  formatRemainingQuota,
  formatQuotaResetCountdownTr,
  getPacificDayKey,
  mergeTtsQuotaSnapshots,
  parseDailyQuotaErrorDetails,
  PRIMARY_GEMINI_TTS_MODEL,
  resolveTopicPreviewSample,
} from './ttsQuotaTracker';

test('formatRemainingQuota shows only what is left, e.g. Gemini Kota: 7', () => {
  assert.equal(formatRemainingQuota(7), 'Gemini Kota: 7');
  assert.equal(formatRemainingQuota(10), 'Gemini Kota: 10');
  assert.equal(formatRemainingQuota(0), 'Gemini Kota: 0');
  assert.equal(formatRemainingQuota(-2), 'Gemini Kota: 0');
});

test('quota state tracks successes, shows 3 left after 7 uses, and syncs 429 PerDay exhaustion cleanly', () => {
  const baseNow = Date.UTC(2026, 11, 11, 12, 0, 0);
  let state = createEmptyQuotaState(baseNow);

  for (let i = 0; i < 7; i++) {
    state = applyGeminiTtsSuccessToState(state, PRIMARY_GEMINI_TTS_MODEL, baseNow);
  }
  const snap7 = computeTtsQuotaSnapshot(state, baseNow);
  assert.equal(snap7.remainingToday, 3);
  assert.equal(snap7.usedToday, 7);
  assert.equal(snap7.dailyLimit, 10);
  assert.equal(snap7.formattedBadge, 'Gemini Kota: 3');
  assert.equal(snap7.isExhausted, false);

  const errMsg =
    'Quota exceeded, limit: 10, Please retry in 19h32m32s. "retryDelay":"70352s"';
  state = applyGeminiTtsExhaustedToState(
    state,
    PRIMARY_GEMINI_TTS_MODEL,
    errMsg,
    baseNow,
  );
  const snapExhausted = computeTtsQuotaSnapshot(state, baseNow);
  assert.equal(snapExhausted.remainingToday, 0);
  assert.equal(snapExhausted.usedToday, 10);
  assert.equal(snapExhausted.formattedBadge, 'Gemini Kota: 0');
  assert.equal(snapExhausted.isExhausted, true);
  assert.ok(snapExhausted.resetAtIso);

  // After reset timestamp passes, quota rolls back to 10 left automatically
  const afterReset = baseNow + 70400 * 1000;
  const snapReset = computeTtsQuotaSnapshot(state, afterReset);
  assert.equal(snapReset.remainingToday, 10);
  assert.equal(snapReset.usedToday, 0);
  assert.equal(snapReset.formattedBadge, 'Gemini Kota: 10');
});

test('parseDailyQuotaErrorDetails extracts limit and retryDelay accurately', () => {
  const now = 1_700_000_000_000;
  const parsed = parseDailyQuotaErrorDetails(
    'limit: 10, model: gemini-3.1-flash-tts ... "retryDelay":"36000s"',
    now,
  );
  assert.equal(parsed.dailyLimit, 10);
  assert.equal(parsed.resetAtMs, now + 36000 * 1000);
});

test('resolveTopicPreviewSample prefers active scenario Sahne 01 voiceover over generic preset quote', () => {
  const res = resolveTopicPreviewSample({
    scenes: [
      {
        id: 1,
        voiceover: 'Stoacılık bize kontrol edemediğimiz fırtınalara direnmemeyi öğretir.',
      },
    ],
    topicInput: 'Stoacılık ve İç Huzur',
    fallbackSampleText: 'Varsayılan örnek',
    fallbackSampleTextEn: 'Default sample',
    languageMode: 'tr',
  });
  assert.equal(res.source, 'scene1');
  assert.equal(
    res.text,
    'Stoacılık bize kontrol edemediğimiz fırtınalara direnmemeyi öğretir.',
  );

  const topicOnly = resolveTopicPreviewSample({
    scenes: [],
    topicInput: 'Gölge Arketipi ve Kendinle Yüzleşmek',
    fallbackSampleText: 'Varsayılan örnek',
    fallbackSampleTextEn: 'Default sample',
    languageMode: 'tr',
  });
  assert.equal(topicOnly.source, 'topic');
  assert.ok(topicOnly.text.includes('Gölge Arketipi'));
});

test('mergeTtsQuotaSnapshots preserves same-day exhausted state across restarts and rolls over next day', () => {
  const day1Now = Date.UTC(2026, 11, 11, 20, 0, 0);
  const day1Key = getPacificDayKey(day1Now);
  const freshServer = computeTtsQuotaSnapshot(createEmptyQuotaState(day1Now), day1Now);
  const localExhausted = {
    dayKey: day1Key,
    snapshot: {
      ...freshServer,
      usedToday: 10,
      remainingToday: 0,
      formattedBadge: 'Gemini Kota: 0',
      isExhausted: true,
      resetAtIso: new Date(day1Now + 12 * 3600 * 1000).toISOString(),
    },
  };

  const mergedSameDay = mergeTtsQuotaSnapshots(freshServer, localExhausted, day1Now);
  assert.equal(mergedSameDay.formattedBadge, 'Gemini Kota: 0');
  assert.equal(mergedSameDay.isExhausted, true);

  // Next Pacific day rolls over cleanly to fresh server snapshot
  const day2Now = day1Now + 24 * 3600 * 1000;
  const freshDay2Server = computeTtsQuotaSnapshot(createEmptyQuotaState(day2Now), day2Now);
  const mergedNextDay = mergeTtsQuotaSnapshots(freshDay2Server, localExhausted, day2Now);
  assert.equal(mergedNextDay.formattedBadge, 'Gemini Kota: 10');
  assert.equal(mergedNextDay.isExhausted, false);
});

test('formatQuotaResetCountdownTr and estimateVoiceoverQuotaCost format clean Turkish pre-voiceover summaries', () => {
  const now = Date.UTC(2026, 11, 11, 13, 0, 0);
  assert.equal(
    formatQuotaResetCountdownTr(new Date(now + (18 * 60 + 45) * 60_000).toISOString(), now),
    '18 sa 45 dk',
  );
  assert.equal(
    formatQuotaResetCountdownTr(new Date(now + 25 * 60_000).toISOString(), now),
    '25 dk',
  );

  const previewFree = estimateVoiceoverQuotaCost({
    action: 'preview',
    engineMode: 'neural_free',
  });
  assert.equal(previewFree.willSpendQuota, false);

  const previewGemini = estimateVoiceoverQuotaCost({
    action: 'preview',
    engineMode: 'auto',
    isCachedLocally: false,
  });
  assert.equal(previewGemini.willSpendQuota, true);
  assert.equal(previewGemini.minCost, 1);

  const buildGemini = estimateVoiceoverQuotaCost({
    action: 'build',
    engineMode: 'auto',
    sceneCount: 5,
    whisperFinalScene: true,
  });
  assert.equal(buildGemini.willSpendQuota, true);
  assert.equal(buildGemini.minCost, 2);
});


test('a new API key does not inherit the old key\'s exhausted count from the browser', () => {
  const now = Date.now();
  const day = getPacificDayKey(now);
  const oldKeySnap = {...computeTtsQuotaSnapshot(createEmptyQuotaState(now), now), usedToday: 10, remainingToday: 0, isExhausted: true, keyId: 'oldkey'};
  const freshNewKey = {...computeTtsQuotaSnapshot(createEmptyQuotaState(now), now), keyId: 'newkey'};
  const merged = mergeTtsQuotaSnapshots(freshNewKey, {dayKey: day, snapshot: oldKeySnap}, now);
  assert.equal(merged.remainingToday, 10);
  assert.equal(merged.formattedBadge, 'Gemini Kota: 10');
  // Same key still merges conservatively
  const sameKey = mergeTtsQuotaSnapshots({...freshNewKey, keyId: 'oldkey'}, {dayKey: day, snapshot: oldKeySnap}, now);
  assert.equal(sameKey.remainingToday, 0);
});
