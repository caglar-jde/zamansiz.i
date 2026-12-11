import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustRateForFinalWhisper,
  normalizeVoiceEngineMode,
  resolveNeuralVoiceProfile,
  sanitizeNeuralTtsText,
} from './neuralTtsConfig';

const NATIVE_TURKISH_VOICES = new Set(['tr-TR-AhmetNeural', 'tr-TR-EmelNeural']);

test('resolveNeuralVoiceProfile uses strictly 100% native Turkish voices (zero foreign accent) for Turkish scripts', () => {
  const presetIds = [
    'enceladus_intimate',
    'orus_deep',
    'algenib_night',
    'iapetus_modern',
    'schedar_wise',
    'achird_warm',
    'aoede_poetic',
    'sulafat_clear',
    'neural_native_tr',
    'neural_native_emel',
  ];

  for (const presetId of presetIds) {
    const profile = resolveNeuralVoiceProfile({presetId, language: 'tr'});
    assert.ok(
      NATIVE_TURKISH_VOICES.has(profile.voice),
      `Expected zero-accent native Turkish voice for ${presetId}, got ${profile.voice}`,
    );
    assert.ok(
      NATIVE_TURKISH_VOICES.has(profile.fallbackVoice),
      `Expected native Turkish fallback voice for ${presetId}, got ${profile.fallbackVoice}`,
    );
  }

  assert.equal(
    resolveNeuralVoiceProfile({presetId: 'enceladus_intimate', language: 'tr'}).voice,
    'tr-TR-AhmetNeural',
  );
  assert.equal(
    resolveNeuralVoiceProfile({presetId: 'aoede_poetic', language: 'tr'}).voice,
    'tr-TR-EmelNeural',
  );
  assert.equal(
    resolveNeuralVoiceProfile({presetId: 'sulafat_clear', language: 'tr'}).voice,
    'tr-TR-EmelNeural',
  );
});

test('resolveNeuralVoiceProfile maps distinct natural US English voices in English mode', () => {
  const enMale = resolveNeuralVoiceProfile({
    presetId: 'enceladus_intimate',
    language: 'en',
  });
  const enDeep = resolveNeuralVoiceProfile({
    presetId: 'algenib_night',
    language: 'en',
  });
  const enFemale = resolveNeuralVoiceProfile({
    presetId: 'aoede_poetic',
    language: 'en',
  });
  assert.notEqual(enMale.voice, enDeep.voice);
  assert.notEqual(enMale.voice, enFemale.voice);
});

test('adjustRateForFinalWhisper slows closing whisper cleanly without extreme distortion', () => {
  assert.equal(adjustRateForFinalWhisper('-4%'), '-15%');
  assert.equal(adjustRateForFinalWhisper('+2%'), '-9%');
  assert.equal(adjustRateForFinalWhisper('-18%'), '-22%');
});

test('sanitizeNeuralTtsText removes XML tags/control chars safely', () => {
  const cleaned = sanitizeNeuralTtsText('Merhaba <break time="5s"/> & dünya\u0007!');
  assert.ok(!cleaned.includes('<'));
  assert.ok(!cleaned.includes('>'));
  assert.ok(!cleaned.includes('&'));
  assert.ok(cleaned.includes('Merhaba'));
  assert.ok(cleaned.includes('dünya'));
});

test('normalizeVoiceEngineMode defaults unknown inputs safely to auto', () => {
  assert.equal(normalizeVoiceEngineMode('auto'), 'auto');
  assert.equal(normalizeVoiceEngineMode('neural_free'), 'neural_free');
  assert.equal(normalizeVoiceEngineMode('gemini_only'), 'gemini_only');
  assert.equal(normalizeVoiceEngineMode('invalid'), 'auto');
  assert.equal(normalizeVoiceEngineMode(undefined), 'auto');
});
