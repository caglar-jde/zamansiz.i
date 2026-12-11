import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWordTimingsFromPcm,
  computeWordTimingWeights,
  detectSpeechTimelineFromPcm,
  resolveGlobalWordIndexAtTime,
  resolveSyncedSubtitleState,
  resolveWeightedWordPositionFromProgress,
} from './subtitleTiming';

function makeToneSignal(
  sampleRate: number,
  totalSec: number,
  speechSegments: Array<[number, number]>,
): Float32Array {
  const len = Math.round(sampleRate * totalSec);
  const samples = new Float32Array(len);
  for (const [startSec, endSec] of speechSegments) {
    const startIdx = Math.max(0, Math.round(startSec * sampleRate));
    const endIdx = Math.min(len, Math.round(endSec * sampleRate));
    for (let i = startIdx; i < endIdx; i++) {
      samples[i] = 0.25 * Math.sin((2 * Math.PI * 220 * i) / sampleRate);
    }
  }
  return samples;
}

test('computeWordTimingWeights gives longer Turkish words and punctuation pauses higher weights', () => {
  const shortWord = computeWordTimingWeights('bir');
  const longWord = computeWordTimingWeights('karşılaştığımızda');
  const commaWord = computeWordTimingWeights('sessizlik,');
  const periodWord = computeWordTimingWeights('biter.');

  assert.ok(longWord.speakWeight > shortWord.speakWeight * 2);
  assert.ok(commaWord.pauseWeight > 0.8);
  assert.ok(periodWord.pauseWeight > commaWord.pauseWeight);
});

test('detectSpeechTimelineFromPcm accurately detects leading silence, internal pause, and speech end', () => {
  const sr = 24000;
  // 0.4s leading silence, 1.4s first clause, 0.6s pause, 1.2s second clause, 0.4s trailing silence
  const pcm = makeToneSignal(sr, 4.0, [
    [0.4, 1.8],
    [2.4, 3.6],
  ]);

  const analysis = detectSpeechTimelineFromPcm(pcm, sr);
  assert.ok(Math.abs(analysis.speechStartSec - 0.4) < 0.05);
  assert.ok(Math.abs(analysis.speechEndSec - 3.6) < 0.05);
  assert.equal(analysis.pauses.length, 1);
  assert.ok(Math.abs(analysis.pauses[0].startSec - 1.8) < 0.06);
  assert.ok(Math.abs(analysis.pauses[0].endSec - 2.4) < 0.06);
});

test('buildWordTimingsFromPcm locks clause boundary to real detected audio pause for slow narration', () => {
  const sr = 24000;
  const text = 'Günün sonunda herkes gitti, sessizce yok olmaktır o.';
  // Slow narrator: 0.35s leading silence, first 4 words from 0.35..2.35s, long 0.85s breath pause, last 4 words from 3.20..5.20s
  const pcm = makeToneSignal(sr, 5.6, [
    [0.35, 2.35],
    [3.2, 5.2],
  ]);

  const timeline = buildWordTimingsFromPcm(text, pcm, sr);
  assert.equal(timeline.words.length, 8);

  // During the 0.85s pause (at t = 2.75s), highlight must stay on "gitti," (index 3) and NOT jump ahead to "sessizce" (index 4)!
  const idxDuringPause = resolveGlobalWordIndexAtTime(timeline, 2.75);
  assert.equal(
    idxDuringPause,
    3,
    `Expected highlight to wait on "gitti," during pause, got word index ${idxDuringPause}`,
  );

  // Once second clause starts at 3.25s, highlight advances cleanly to "sessizce" (index 4)
  const idxAfterPause = resolveGlobalWordIndexAtTime(timeline, 3.25);
  assert.equal(idxAfterPause, 4);

  // Near the very end (5.0s), highlight reaches "o." (index 7)
  const idxNearEnd = resolveGlobalWordIndexAtTime(timeline, 5.1);
  assert.equal(idxNearEnd, 7);
});

test('resolveSyncedSubtitleState keeps chunk 1 on screen until narrator actually starts chunk 2', () => {
  const sr = 24000;
  const text =
    'Bazen en ağır sessizlik, kimseye anlatamadığın cümlelerin içinde saklıdır. Ve sen bunu geç fark edersin.';
  // Chunk 1 ends at "saklıdır." (index 8), followed by a slow 0.8s pause before "Ve" (index 9)
  const pcm = makeToneSignal(sr, 8.0, [
    [0.3, 4.4],
    [5.2, 7.6],
  ]);
  const timeline = buildWordTimingsFromPcm(text, pcm, sr);

  const stateDuringPause = resolveSyncedSubtitleState({
    text,
    progress: 0.6,
    maxWordsPerChunk: 10,
    audioTimeline: timeline,
    audioElapsedSec: 4.8,
  });
  assert.equal(stateDuringPause.chunkStartIndex, 0);
  assert.equal(stateDuringPause.words[stateDuringPause.activeWordIndex], 'saklıdır.');

  const stateAtChunk2 = resolveSyncedSubtitleState({
    text,
    progress: 0.66,
    maxWordsPerChunk: 10,
    audioTimeline: timeline,
    audioElapsedSec: 5.3,
  });
  assert.ok(stateAtChunk2.chunkStartIndex > 0);
  assert.equal(stateAtChunk2.words[stateAtChunk2.activeWordIndex], 'Ve');
});

test('karaoke fill: active word progress follows the audio timeline inside the word', () => {
  const timeline = {
    text: 'bir iki üç',
    durationSec: 3,
    speechStartSec: 0,
    speechEndSec: 3,
    words: [
      {word: 'bir', index: 0, startSec: 0, endSec: 1},
      {word: 'iki', index: 1, startSec: 1, endSec: 2},
      {word: 'üç', index: 2, startSec: 2, endSec: 3},
    ],
  };
  const mid = resolveSyncedSubtitleState({text: 'bir iki üç', progress: 0, audioTimeline: timeline, audioElapsedSec: 1.25});
  assert.equal(mid.activeWordIndex, 1);
  assert.ok(Math.abs(mid.activeWordProgress - 0.25) < 1e-9);
  const end = resolveSyncedSubtitleState({text: 'bir iki üç', progress: 0, audioTimeline: timeline, audioElapsedSec: 2.99});
  assert.equal(end.activeWordIndex, 2);
  assert.ok(end.activeWordProgress > 0.95);
});

test('karaoke fill: weighted progress gives a 0..1 fraction that grows within a word', () => {
  const words = ['Neden', 'başkalarının', 'erken', 'açan'];
  let lastIndex = -1;
  let lastFraction = -1;
  for (let p = 0; p < 1; p += 0.01) {
    const {index, fraction} = resolveWeightedWordPositionFromProgress(words, p);
    assert.ok(fraction >= 0 && fraction <= 1);
    if (index === lastIndex) assert.ok(fraction >= lastFraction);
    assert.ok(index >= lastIndex);
    lastIndex = index;
    lastFraction = fraction;
  }
  assert.equal(lastIndex, words.length - 1);
});
