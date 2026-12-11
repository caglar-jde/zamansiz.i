import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBatchedTtsScript,
  concatLeadAndWhisperWav,
  encodePcmToWav,
  ensureWavBuffer,
  parseWavBuffer,
  splitWavIntoScenes,
} from './wavSplitter';

test('ensureWavBuffer wraps raw L16 PCM into valid RIFF WAV and leaves existing WAV intact', () => {
  const rawPcm = Buffer.alloc(4800, 0);
  const wrapped = ensureWavBuffer(rawPcm, 'audio/L16;codec=pcm;rate=24000');
  const parsed = parseWavBuffer(wrapped);
  assert.ok(parsed);
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.pcmData.length, rawPcm.length);

  // Calling again on an already-valid WAV should not double-wrap it
  const secondPass = ensureWavBuffer(wrapped, 'audio/wav');
  assert.equal(secondPass.length, wrapped.length);
});

function createSyntheticFiveSceneWav(sampleRate = 24000): {
  wav: Buffer;
  expectedBoundariesSec: number[];
} {
  // 5 spoken bursts separated by 0.8s silences
  const segmentSpecs = [
    {speechSec: 2.1, silenceAfterSec: 0.85},
    {speechSec: 2.6, silenceAfterSec: 0.9},
    {speechSec: 2.3, silenceAfterSec: 0.85},
    {speechSec: 3.0, silenceAfterSec: 0.9},
    {speechSec: 2.4, silenceAfterSec: 0.2},
  ];

  const leadSilenceSec = 0.25;
  const totalSec =
    leadSilenceSec +
    segmentSpecs.reduce((acc, s) => acc + s.speechSec + s.silenceAfterSec, 0);
  const totalFrames = Math.ceil(totalSec * sampleRate);
  const pcm = Buffer.alloc(totalFrames * 2);

  let cursorSec = leadSilenceSec;
  const expectedBoundariesSec: number[] = [];

  for (let i = 0; i < segmentSpecs.length; i++) {
    const {speechSec, silenceAfterSec} = segmentSpecs[i];
    const startFrame = Math.floor(cursorSec * sampleRate);
    const endFrame = Math.min(totalFrames, Math.floor((cursorSec + speechSec) * sampleRate));

    for (let f = startFrame; f < endFrame; f++) {
      const t = f / sampleRate;
      // Modulated voice-like waveform
      const sample =
        Math.sin(2 * Math.PI * (140 + i * 18) * t) * 0.45 +
        Math.sin(2 * Math.PI * 310 * t) * 0.2;
      pcm.writeInt16LE(Math.round(sample * 32767), f * 2);
    }

    cursorSec += speechSec;
    if (i < segmentSpecs.length - 1) {
      expectedBoundariesSec.push(cursorSec + silenceAfterSec / 2);
    }
    cursorSec += silenceAfterSec;
  }

  return {
    wav: encodePcmToWav(pcm, sampleRate, 1, 16),
    expectedBoundariesSec,
  };
}

test('parseWavBuffer and encodePcmToWav round-trip valid 24kHz mono WAV buffers', () => {
  const pcm = Buffer.alloc(24000 * 2);
  pcm.writeInt16LE(12345, 100);
  const wav = encodePcmToWav(pcm, 24000, 1, 16);
  const parsed = parseWavBuffer(wav);
  assert.ok(parsed);
  assert.equal(parsed.sampleRate, 24000);
  assert.equal(parsed.numChannels, 1);
  assert.equal(parsed.bitsPerSample, 16);
  assert.equal(parsed.pcmData.length, pcm.length);
  assert.equal(parsed.pcmData.readInt16LE(100), 12345);
});

test('splitWavIntoScenes accurately locates 4 inter-scene silence gaps and emits 5 valid WAV clips', () => {
  const {wav, expectedBoundariesSec} = createSyntheticFiveSceneWav(24000);
  const texts = [
    'Bize hep kırılmamamız gerektiği öğretildi.',
    'Ama hayat en güvendiğimiz yerden kırar bizi bir gün.',
    'Çoğumuz çatlakları gizleyerek yaşamaya çalışırız.',
    'Japon felsefesinde Kintsugi kırılan yeri altınla onarmak demektir.',
    'Seni sen yapan şey kırılmamış olman değil onarılma biçimindir.',
  ];

  const result = splitWavIntoScenes(wav, texts);
  assert.ok(result, 'Expected valid split result');
  assert.equal(result.clips.length, 5);
  assert.equal(result.confidence, 'high');
  assert.equal(result.splitPointsSec.length, 4);

  for (let i = 0; i < 4; i++) {
    const diff = Math.abs(result.splitPointsSec[i] - expectedBoundariesSec[i]);
    assert.ok(
      diff <= 0.35,
      `Boundary ${i} deviated by ${diff.toFixed(2)}s (got ${result.splitPointsSec[i].toFixed(2)}s vs ${expectedBoundariesSec[i].toFixed(2)}s)`,
    );
  }

  for (const clip of result.clips) {
    const parsedClip = parseWavBuffer(clip);
    assert.ok(parsedClip, 'Every split clip must be a valid RIFF WAV');
    assert.ok(parsedClip.pcmData.length > 24000 * 2 * 1.5, 'Each clip should retain >1.5s audio');
  }
});

test('splitWavIntoScenes returns single clip untouched when sceneCount is 1', () => {
  const {wav} = createSyntheticFiveSceneWav(24000);
  const res = splitWavIntoScenes(wav, ['Tek sahnelik metin.']);
  assert.ok(res);
  assert.equal(res.clips.length, 1);
  assert.equal(res.clips[0], wav);
});

test('buildBatchedTtsScript joins scenes with clean ellipsis pause markers', () => {
  const script = buildBatchedTtsScript(['Birinci cümle.', '  İkinci   cümle. ']);
  assert.equal(script, 'Birinci cümle.\n\n...\n\nİkinci cümle.');
});

test('concatLeadAndWhisperWav inserts breath pause and gently softens whisper tail below lead RMS', () => {
  const sr = 24000;
  const makeToneWav = (durationSec: number, amplitude: number, freqHz: number) => {
    const frames = Math.floor(sr * durationSec);
    const pcm = Buffer.alloc(frames * 2);
    for (let i = 0; i < frames; i++) {
      const sample = Math.sin((2 * Math.PI * freqHz * i) / sr) * amplitude;
      pcm.writeInt16LE(Math.round(sample * 32767), i * 2);
    }
    return encodePcmToWav(pcm, sr, 1, 16);
  };

  const leadWav = makeToneWav(1.0, 0.5, 220);
  const whisperWav = makeToneWav(1.0, 0.5, 180);
  const combined = concatLeadAndWhisperWav(leadWav, whisperWav, {
    pauseSec: 0.32,
    whisperTargetRmsRatio: 0.62,
  });

  assert.ok(combined, 'Expected non-null combined WAV buffer');
  const parsed = parseWavBuffer(combined);
  assert.ok(parsed);
  const totalSec = parsed.pcmData.length / 2 / sr;
  assert.ok(
    totalSec >= 2.25 && totalSec <= 2.42,
    `Expected ~2.32s combined audio with pause, got ${totalSec.toFixed(2)}s`,
  );

  const measureRms = (startSec: number, endSec: number) => {
    const startIdx = Math.floor(startSec * sr);
    const endIdx = Math.min(parsed.pcmData.length / 2, Math.floor(endSec * sr));
    let sumSq = 0;
    let count = 0;
    for (let i = startIdx; i < endIdx; i++) {
      const s = parsed.pcmData.readInt16LE(i * 2) / 32768;
      sumSq += s * s;
      count++;
    }
    return count > 0 ? Math.sqrt(sumSq / count) : 0;
  };

  const leadRms = measureRms(0.15, 0.85);
  const pauseRms = measureRms(1.05, 1.27);
  const whisperRms = measureRms(1.45, 2.15);

  assert.ok(pauseRms < 0.005, `Expected quiet breath pause, got RMS ${pauseRms}`);
  assert.ok(
    whisperRms < leadRms * 0.72 && whisperRms > leadRms * 0.45,
    `Expected whisper tail RMS (${whisperRms.toFixed(3)}) noticeably softer than lead (${leadRms.toFixed(3)})`,
  );
});

