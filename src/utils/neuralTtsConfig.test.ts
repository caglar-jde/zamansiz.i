import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeVoiceEngineMode,
  resolveNeuralVoiceProfile,
  sanitizeNeuralTtsText,
} from './neuralTtsConfig';

test('resolveNeuralVoiceProfile uses verified Multilingual V2 voices (never legacy AhmetNeural) with backup voices', () => {
  const presetIds = [
    'studio_clear',
    'neural_reels_punchy',
    'neural_deep_story',
    'charon',
    'fenrir',
    'puck',
    'night_whisper',
    'stoic_firm',
    'poetic_melancholy',
    'wise_mentor',
    'punchy_modern',
  ];

  for (const presetId of presetIds) {
    const profile = resolveNeuralVoiceProfile({presetId, language: 'tr'});
    assert.ok(
      profile.voice.includes('MultilingualNeural'),
      `Expected modern Multilingual neural voice for ${presetId}, got ${profile.voice}`,
    );
    assert.ok(
      profile.fallbackVoice.includes('MultilingualNeural'),
      `Expected valid fallback voice for ${presetId}`,
    );
    assert.notEqual(profile.voice, 'tr-TR-AhmetNeural');
    assert.notEqual(profile.voice, 'en-US-AndrewMultilingualNeural');
  }

  const punchy = resolveNeuralVoiceProfile({
    presetId: 'neural_reels_punchy',
    language: 'tr',
  });
  assert.equal(punchy.voice, 'en-AU-WilliamMultilingualNeural');
  assert.ok(punchy.rate.startsWith('+'), 'Punchy Reels voice should use crisp upbeat rate');
});

test('resolveNeuralVoiceProfile maps distinct voices for punchy vs deep presets in English mode', () => {
  const enPunchy = resolveNeuralVoiceProfile({
    presetId: 'neural_reels_punchy',
    language: 'en',
  });
  const enDeep = resolveNeuralVoiceProfile({
    presetId: 'neural_deep_story',
    language: 'en',
  });
  assert.notEqual(enPunchy.voice, enDeep.voice);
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
