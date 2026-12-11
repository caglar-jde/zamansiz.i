import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeActiveRms,
  computeActiveZeroCrossingRate,
  float32ToInt16Buffer,
  int16BufferToFloat32,
  spliceLeadAndNaturalWhisperPcm,
  synthesizeNaturalWhisperPcm,
  synthesizeLpcWhisperPcm,
  synthesizeSoftWhisperPcm,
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

/** Power at one frequency (Goertzel) over a voiced stretch of the signal */
function tonePower(x: Float32Array, sr: number, hz: number): number {
  const start = Math.round(sr * 0.15);
  const end = Math.round(sr * 0.5);
  const k = 2 * Math.cos((2 * Math.PI * hz) / sr);
  let s1 = 0, s2 = 0;
  for (let i = start; i < end; i++) {
    const s0 = x[i] + k * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return s1 * s1 + s2 * s2 - k * s1 * s2;
}

/** How clearly the 750 Hz vowel formant tone stands out from the noise next to it */
function formantClarity(x: Float32Array, sr: number): number {
  return tonePower(x, sr, 750) / Math.max(1e-12, tonePower(x, sr, 990));
}

test('synthesizeSoftWhisperPcm keeps the real voice (clear words), quieter, clean and unclipped', () => {
  const sr = 24000;
  const voiced = makeVoicedSpeechMock(sr, 1.5, 0.6);
  const soft = synthesizeSoftWhisperPcm(voiced, sr, {targetRmsRatio: 0.6});
  assert.equal(soft.length, voiced.length);

  // The vowel tones survive (clear words), unlike the old noise vocoder
  const softClarity = formantClarity(soft, sr);
  const vocodedClarity = formantClarity(synthesizeNaturalWhisperPcm(voiced, sr), sr);
  assert.ok(softClarity > 50, `soft clarity ${softClarity.toFixed(1)}`);
  assert.ok(softClarity > vocodedClarity * 10, `soft ${softClarity.toFixed(1)} vs vocoder ${vocodedClarity.toFixed(1)}`);

  const ratio = computeActiveRms(soft) / computeActiveRms(voiced);
  assert.ok(ratio > 0.45 && ratio < 0.75, `level ratio ${ratio.toFixed(2)}`);

  let peak = 0;
  for (const v of soft) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak < 1, `peak ${peak}`);

  // Silence between syllables stays silent (no hiss)
  let gapPeak = 0;
  for (const v of soft.slice(Math.round(sr * 0.65), Math.round(sr * 0.75))) gapPeak = Math.max(gapPeak, Math.abs(v));
  assert.ok(gapPeak < 0.01, `gap peak ${gapPeak}`);
});

test('synthesizeLpcWhisperPcm makes a real whisper: no vocal-fold buzz, mouth shape kept, quieter, clean', () => {
  const sr = 24000;
  const voiced = makeVoicedSpeechMock(sr, 1.5, 0.5);
  const whisper = synthesizeLpcWhisperPcm(voiced, sr, {targetRmsRatio: 0.55});
  assert.equal(whisper.length, voiced.length);
  for (const v of whisper) assert.ok(Number.isFinite(v));

  // The 140 Hz vocal-fold tone is gone (it dominates the voiced input)
  const buzzIn = tonePower(voiced, sr, 140) / Math.max(1e-12, tonePower(voiced, sr, 750));
  const buzzOut = tonePower(whisper, sr, 140) / Math.max(1e-12, tonePower(whisper, sr, 750));
  assert.ok(buzzOut < buzzIn * 0.05, `buzz in ${buzzIn.toFixed(2)} out ${buzzOut.toFixed(4)}`);

  // Breathy (noise-excited) rather than tonal
  assert.ok(computeActiveZeroCrossingRate(whisper, sr) > computeActiveZeroCrossingRate(voiced, sr) * 2);

  const ratio = computeActiveRms(whisper) / computeActiveRms(voiced);
  assert.ok(ratio > 0.35 && ratio < 0.8, `level ratio ${ratio.toFixed(2)}`);

  let peak = 0;
  for (const v of whisper) peak = Math.max(peak, Math.abs(v));
  assert.ok(peak < 1, `peak ${peak}`);

  // Silence between syllables stays silent, and the second syllable is not cut off
  let gapPeak = 0;
  for (const v of whisper.slice(Math.round(sr * 0.62), Math.round(sr * 0.74))) gapPeak = Math.max(gapPeak, Math.abs(v));
  assert.ok(gapPeak < 0.01, `gap peak ${gapPeak}`);
  const tail = computeActiveRms(whisper.slice(Math.round(sr * 1.1), Math.round(sr * 1.28)));
  assert.ok(tail > computeActiveRms(whisper) * 0.3, `tail ${tail}`);
});
