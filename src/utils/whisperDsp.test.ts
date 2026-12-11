import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeActiveRms,
  computeActiveZeroCrossingRate,
  float32ToInt16Buffer,
  int16BufferToFloat32,
  spliceLeadAndNaturalWhisperPcm,
  synthesizeNaturalWhisperPcm,
} from './whisperDsp';

function makeVoicedSpeechMock(sampleRate: number, sec: number, amp = 0.25): Float32Array {
  const n = Math.round(sampleRate * sec);
  const out = new Float32Array(n);
  // Simulated male voice: 140Hz fundamental + formants at 750Hz, 1450Hz, 2600Hz
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    // Two syllables with a 0.25s quiet pause in between
    const env =
      (t > 0.1 && t < 0.55) || (t > 0.8 && t < 1.3)
        ? 1
        : 0;
    const voiced =
      0.55 * Math.sin(2 * Math.PI * 140 * t) +
      0.28 * Math.sin(2 * Math.PI * 750 * t) +
      0.16 * Math.sin(2 * Math.PI * 1450 * t) +
      0.08 * Math.sin(2 * Math.PI * 2600 * t);
    out[i] = voiced * amp * env;
  }
  return out;
}

test('synthesizeNaturalWhisperPcm converts voiced speech into quieter, breathier whisper with zero silence hiss', () => {
  const sr = 24000;
  const voiced = makeVoicedSpeechMock(sr, 1.5, 0.28);
  const whispered = synthesizeNaturalWhisperPcm(voiced, sr);

  assert.equal(whispered.length, voiced.length);

  const voicedRms = computeActiveRms(voiced);
  const whisperRms = computeActiveRms(whispered);
  assert.ok(
    whisperRms < voicedRms * 0.78 && whisperRms > voicedRms * 0.35,
    `Expected hushed intimate whisper RMS (${whisperRms.toFixed(4)}) vs voiced (${voicedRms.toFixed(4)})`,
  );

  // Genuine acoustic whisper has much higher zero-crossing rate (breathy formant aspiration vs 140Hz buzz)
  const voicedZcr = computeActiveZeroCrossingRate(voiced, sr);
  const whisperZcr = computeActiveZeroCrossingRate(whispered, sr);
  assert.ok(
    whisperZcr > voicedZcr * 2.0,
    `Expected breathier ZCR in whisper (${whisperZcr.toFixed(0)} Hz) vs voiced (${voicedZcr.toFixed(0)} Hz)`,
  );

  // Inter-syllable silence gap (t = 0.65..0.75s) must stay near zero (zero static hiss)
  const gapSlice = whispered.slice(Math.round(sr * 0.65), Math.round(sr * 0.75));
  let gapPeak = 0;
  for (let i = 0; i < gapSlice.length; i++) {
    if (Math.abs(gapSlice[i]) > gapPeak) gapPeak = Math.abs(gapSlice[i]);
  }
  assert.ok(gapPeak < 0.015, `Expected clean silence gap without hiss, got peak ${gapPeak}`);
});

test('spliceLeadAndNaturalWhisperPcm joins lead and whispered tail smoothly with clear dynamic drop', () => {
  const sr = 24000;
  const lead = makeVoicedSpeechMock(sr, 1.4, 0.28);
  const tail = makeVoicedSpeechMock(sr, 1.2, 0.28);
  const merged = spliceLeadAndNaturalWhisperPcm(lead, tail, sr, 0.075);

  assert.ok(merged.length > lead.length);
  const firstHalfRms = computeActiveRms(merged.slice(0, Math.round(sr * 1.1)));
  const tailRms = computeActiveRms(merged.slice(merged.length - Math.round(sr * 0.9)));
  assert.ok(
    tailRms < firstHalfRms * 0.75,
    `Expected whisper tail (${tailRms.toFixed(4)}) to drop gently below lead (${firstHalfRms.toFixed(4)})`,
  );

  // Int16 round-trip integrity check
  const pcmBuf = float32ToInt16Buffer(merged);
  const decoded = int16BufferToFloat32(pcmBuf);
  assert.equal(decoded.length, merged.length);
});
