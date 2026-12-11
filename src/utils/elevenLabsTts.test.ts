import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildElevenLabsSceneText,
  describeElevenLabsError,
  estimateElevenLabsCredits,
  resolveElevenLabsVoice,
} from './elevenLabsTts';

test('final scene gets the native whisper tag before the closing clause', () => {
  assert.equal(
    buildElevenLabsSceneText('Belki de geç kalmadın; sadece unuttun.', {
      leadText: 'Belki de geç kalmadın;',
      whisperText: 'sadece unuttun.',
    }),
    'Belki de geç kalmadın; [whispers] sadece unuttun.',
  );
  assert.equal(
    buildElevenLabsSceneText('Sadece unuttun.', {leadText: '', whisperText: 'Sadece unuttun.'}),
    '[whispers] Sadece unuttun.',
  );
  assert.equal(buildElevenLabsSceneText('  Normal   sahne. ', null), 'Normal sahne.');
});

test('credit estimate counts spoken characters only', () => {
  assert.equal(estimateElevenLabsCredits(['abc [whispers] de']), 6);
  assert.equal(estimateElevenLabsCredits(['ab', 'cd']), 4);
});

test('unknown preset falls back to a premade male voice', () => {
  assert.equal(resolveElevenLabsVoice('nope').name, 'George');
  assert.equal(resolveElevenLabsVoice('eleven_george').name, 'George');
});

test('errors become short Turkish messages', () => {
  assert.match(
    describeElevenLabsError(401, '{"detail":{"status":"quota_exceeded"}}'),
    /kredin bu ay için bitti/,
  );
  assert.match(
    describeElevenLabsError(402, '{"detail":{"code":"paid_plan_required"}}'),
    /ücretsiz planda/,
  );
  assert.match(describeElevenLabsError(401, 'x'), /anahtarı geçersiz/);
  assert.match(describeElevenLabsError(429, ''), /yoğun/);
});
