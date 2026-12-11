/**
 * Waveform-locked subtitle & word-highlight timing engine.
 *
 * Prevents on-screen captions and gold active-word highlights from racing ahead
 * of slow or expressive narrators by:
 * 1. Scanning real decoded PCM audio to find exact speech start, speech end,
 *    and internal breath/punctuation silence pauses.
 * 2. Weighting every word by Turkish/English syllable count, character length,
 *    and trailing punctuation pause weight instead of uniform word counts.
 * 3. Aligning punctuation clause breaks to real detected audio pauses so the
 *    highlight waits faithfully whenever the narrator pauses or slows down.
 */

export interface WordTiming {
  word: string;
  index: number;
  startSec: number;
  endSec: number;
}

export interface SpeechTimelineAnalysis {
  durationSec: number;
  speechStartSec: number;
  speechEndSec: number;
  /** Internal silence pauses sorted chronologically */
  pauses: Array<{startSec: number; endSec: number; durationSec: number}>;
}

export interface AudioSyncedWordTimeline {
  text: string;
  durationSec: number;
  speechStartSec: number;
  speechEndSec: number;
  words: WordTiming[];
}

export interface SubtitleChunkSlice {
  words: string[];
  startIndex: number;
  endIndex: number; // exclusive
}

export interface ActiveSubtitleStateResult {
  words: string[];
  activeWordIndex: number;
  /** How far the active word has been spoken (0..1), for the karaoke fill */
  activeWordProgress: number;
  chunkProgress: number;
  chunkStartIndex: number;
}

const VOWEL_REGEX = /[aeıioöuüâîûAEIİOÖUÜÂÎÛyY]/g;

function stripEdgePunct(word: string): string {
  return word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

/**
 * Computes spoken articulation weight + post-word punctuation pause weight
 * in approximate syllable units for Turkish & English words.
 */
export function computeWordTimingWeights(word: string): {
  speakWeight: number;
  pauseWeight: number;
  punctuationStrength: number;
} {
  const clean = stripEdgePunct(word);
  if (!clean) {
    return {speakWeight: 0.45, pauseWeight: 0.5, punctuationStrength: 0};
  }

  // Count Turkish/English vowel nuclei (excluding standalone English 'y' when other vowels exist)
  const rawVowels = clean.match(VOWEL_REGEX) ?? [];
  const coreVowels = clean.match(/[aeıioöuüâîûAEIİOÖUÜÂÎÛ]/g) ?? [];
  const syllableCount = Math.max(
    1,
    coreVowels.length > 0 ? coreVowels.length : rawVowels.length,
  );

  // Articulation weight: syllables dominate, with gentle adjustment for consonant clusters
  const speakWeight = Math.max(0.75, syllableCount * 1.0 + clean.length * 0.14);

  const trimmed = word.trim();
  let pauseWeight = 0;
  let punctuationStrength = 0;

  if (/(\.{3}|…)[”"’')]*$/.test(trimmed)) {
    pauseWeight = 2.9;
    punctuationStrength = 3;
  } else if (/[.!?][”"’')]*$/.test(trimmed)) {
    pauseWeight = 2.3;
    punctuationStrength = 3;
  } else if (/[;:—–][”"’')]*$/.test(trimmed)) {
    pauseWeight = 1.65;
    punctuationStrength = 2;
  } else if (/,[”"’')]*$/.test(trimmed)) {
    pauseWeight = 1.15;
    punctuationStrength = 1;
  }

  return {speakWeight, pauseWeight, punctuationStrength};
}

/**
 * Splits narration words into balanced 1-2 line chunks, preferring natural
 * punctuation boundaries near the target chunk length so sentences don't split awkwardly.
 */
export function partitionWordsIntoSubtitleChunks(
  words: string[],
  maxWordsPerChunk = 10,
): SubtitleChunkSlice[] {
  if (words.length === 0) return [];
  if (words.length <= maxWordsPerChunk) {
    return [{words, startIndex: 0, endIndex: words.length}];
  }

  const chunkCount = Math.ceil(words.length / maxWordsPerChunk);
  const targetPerChunk = Math.ceil(words.length / chunkCount);
  const chunks: SubtitleChunkSlice[] = [];
  let cursor = 0;

  while (cursor < words.length) {
    const remaining = words.length - cursor;
    if (remaining <= maxWordsPerChunk) {
      chunks.push({
        words: words.slice(cursor),
        startIndex: cursor,
        endIndex: words.length,
      });
      break;
    }

    // Look for a clean punctuation break within [target-2, min(maxWordsPerChunk, remaining-2)]
    const minEnd = Math.min(words.length - 2, cursor + Math.max(3, targetPerChunk - 2));
    const maxEnd = Math.min(words.length - 2, cursor + maxWordsPerChunk);
    let chosenEnd = Math.min(words.length, cursor + targetPerChunk);

    let bestScore = -1;
    for (let end = minEnd; end <= maxEnd; end++) {
      const {punctuationStrength} = computeWordTimingWeights(words[end - 1]);
      if (punctuationStrength > 0) {
        const distPenalty = Math.abs(end - (cursor + targetPerChunk)) * 0.25;
        const score = punctuationStrength - distPenalty;
        if (score > bestScore) {
          bestScore = score;
          chosenEnd = end;
        }
      }
    }

    chunks.push({
      words: words.slice(cursor, chosenEnd),
      startIndex: cursor,
      endIndex: chosenEnd,
    });
    cursor = chosenEnd;
  }

  return chunks;
}

/**
 * Scans raw mono PCM float samples (`-1..1`) in 20ms RMS frames to locate
 * exact voice onset, voice offset, and internal silent pauses.
 */
export function detectSpeechTimelineFromPcm(
  samples: Float32Array | number[],
  sampleRate: number,
  fallbackDurationSec?: number,
): SpeechTimelineAnalysis {
  const safeRate = Math.max(1000, sampleRate || 24000);
  const durationSec =
    samples.length > 0
      ? samples.length / safeRate
      : Math.max(0.5, fallbackDurationSec ?? 1);

  if (samples.length === 0) {
    return {
      durationSec,
      speechStartSec: 0,
      speechEndSec: durationSec,
      pauses: [],
    };
  }

  const frameSec = 0.02; // 20ms RMS analysis frames
  const frameSamples = Math.max(64, Math.round(safeRate * frameSec));
  const numFrames = Math.ceil(samples.length / frameSamples);
  const rmsFrames = new Float32Array(numFrames);

  let peakRms = 0;
  for (let f = 0; f < numFrames; f++) {
    const start = f * frameSamples;
    const end = Math.min(samples.length, start + frameSamples);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const v = samples[i];
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    rmsFrames[f] = rms;
    if (rms > peakRms) peakRms = rms;
  }

  if (peakRms < 0.002) {
    return {
      durationSec,
      speechStartSec: 0,
      speechEndSec: durationSec,
      pauses: [],
    };
  }

  // Adaptive threshold keeps soft whispered tails inside speechEndSec
  const activeThreshold = Math.max(0.004, peakRms * 0.035);
  const pauseThreshold = Math.max(0.004, peakRms * 0.042);

  let firstActive = 0;
  while (firstActive < numFrames && rmsFrames[firstActive] < activeThreshold) {
    firstActive++;
  }
  let lastActive = numFrames - 1;
  while (lastActive > firstActive && rmsFrames[lastActive] < activeThreshold) {
    lastActive--;
  }

  const speechStartSec = Math.max(0, firstActive * frameSec);
  const speechEndSec = Math.min(
    durationSec,
    Math.max(speechStartSec + 0.15, (lastActive + 1) * frameSec),
  );

  // Detect internal silence runs >= 180ms (9 frames)
  const minPauseFrames = 9;
  const pauses: Array<{startSec: number; endSec: number; durationSec: number}> = [];
  let silenceStart = -1;

  for (let f = firstActive + 2; f <= lastActive - 2; f++) {
    if (rmsFrames[f] < pauseThreshold) {
      if (silenceStart === -1) silenceStart = f;
    } else if (silenceStart !== -1) {
      const lenFrames = f - silenceStart;
      if (lenFrames >= minPauseFrames) {
        const startSec = silenceStart * frameSec;
        const endSec = f * frameSec;
        pauses.push({
          startSec,
          endSec,
          durationSec: endSec - startSec,
        });
      }
      silenceStart = -1;
    }
  }

  return {
    durationSec,
    speechStartSec,
    speechEndSec,
    pauses,
  };
}

function distributeWordsOverSpan(
  words: string[],
  startWordIndex: number,
  spanStartSec: number,
  spanEndSec: number,
): WordTiming[] {
  const safeSpan = Math.max(0.05, spanEndSec - spanStartSec);
  const weights = words.map((w, idx) => {
    const info = computeWordTimingWeights(w);
    // Don't add post-word pause weight after the final word of the span
    const pauseW = idx < words.length - 1 ? info.pauseWeight : 0;
    return {
      speakW: info.speakWeight,
      pauseW,
      totalW: info.speakWeight + pauseW,
    };
  });
  const sumW = weights.reduce((acc, w) => acc + w.totalW, 0) || 1;

  const result: WordTiming[] = [];
  let cursor = spanStartSec;
  for (let i = 0; i < words.length; i++) {
    const w = weights[i];
    const slotDur = (w.totalW / sumW) * safeSpan;
    const speakDur = (w.speakW / sumW) * safeSpan;
    const startSec = cursor;
    const endSec =
      i === words.length - 1 ? spanEndSec : Math.min(spanEndSec, startSec + Math.max(0.04, speakDur));
    result.push({
      word: words[i],
      index: startWordIndex + i,
      startSec,
      endSec,
    });
    cursor += slotDur;
  }
  return result;
}

/**
 * Builds per-word timestamps locked to real decoded PCM audio onset, offset,
 * internal silence pauses, and Turkish/English syllable duration weights.
 */
export function buildWordTimingsFromPcm(
  text: string,
  samples: Float32Array | number[],
  sampleRate: number,
  totalDurationSec?: number,
): AudioSyncedWordTimeline {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const analysis = detectSpeechTimelineFromPcm(samples, sampleRate, totalDurationSec);

  if (words.length === 0) {
    return {
      text: '',
      durationSec: analysis.durationSec,
      speechStartSec: analysis.speechStartSec,
      speechEndSec: analysis.speechEndSec,
      words: [],
    };
  }

  // Compute cumulative expected normalized position of every word boundary
  const wordMeta = words.map((w, idx) => {
    const info = computeWordTimingWeights(w);
    const pauseW = idx < words.length - 1 ? info.pauseWeight : 0;
    return {
      word: w,
      speakW: info.speakWeight,
      pauseW,
      totalW: info.speakWeight + pauseW,
      punctuationStrength: idx < words.length - 1 ? info.punctuationStrength : 0,
    };
  });
  const totalTextWeight = wordMeta.reduce((acc, m) => acc + m.totalW, 0) || 1;

  // Candidate punctuation breaks inside the text (split AFTER word `boundaryWordIdx`)
  const textBreaks: Array<{
    afterWordIdx: number;
    expectedNormPos: number;
    strength: number;
  }> = [];
  let cumW = 0;
  for (let i = 0; i < wordMeta.length - 1; i++) {
    cumW += wordMeta[i].totalW;
    if (wordMeta[i].punctuationStrength > 0) {
      textBreaks.push({
        afterWordIdx: i,
        expectedNormPos: cumW / totalTextWeight,
        strength: wordMeta[i].punctuationStrength,
      });
    }
  }

  // Align real detected audio pauses with matching punctuation breaks in chronological order
  const speechSpan = Math.max(0.1, analysis.speechEndSec - analysis.speechStartSec);
  const matchedAnchors: Array<{
    afterWordIdx: number;
    pauseStartSec: number;
    pauseEndSec: number;
  }> = [];

  if (analysis.pauses.length > 0 && textBreaks.length > 0) {
    // Sort pauses longest-first and greedily match each to the closest compatible text break
    const sortedPauses = [...analysis.pauses].sort(
      (a, b) => b.durationSec - a.durationSec,
    );
    const usedBreakIndices = new Set<number>();

    for (const pause of sortedPauses) {
      const pauseMidNorm =
        ((pause.startSec + pause.endSec) * 0.5 - analysis.speechStartSec) /
        speechSpan;

      let bestBreakIdx = -1;
      let bestCost = Infinity;

      for (let bIdx = 0; bIdx < textBreaks.length; bIdx++) {
        if (usedBreakIndices.has(bIdx)) continue;
        const br = textBreaks[bIdx];
        const diff = Math.abs(br.expectedNormPos - pauseMidNorm);
        // Must be reasonably close in timeline (within 22%) and preserve monotonic ordering
        if (diff > 0.22) continue;

        const violatesOrder = matchedAnchors.some(
          (a) =>
            (br.afterWordIdx < a.afterWordIdx && pause.startSec >= a.pauseStartSec) ||
            (br.afterWordIdx > a.afterWordIdx && pause.startSec <= a.pauseStartSec),
        );
        if (violatesOrder) continue;

        const cost = diff - br.strength * 0.015;
        if (cost < bestCost) {
          bestCost = cost;
          bestBreakIdx = bIdx;
        }
      }

      if (bestBreakIdx !== -1) {
        usedBreakIndices.add(bestBreakIdx);
        matchedAnchors.push({
          afterWordIdx: textBreaks[bestBreakIdx].afterWordIdx,
          pauseStartSec: pause.startSec,
          pauseEndSec: pause.endSec,
        });
      }
    }

    matchedAnchors.sort((a, b) => a.afterWordIdx - b.afterWordIdx);
  }

  // Build aligned spans between anchors (each anchor locks text pause to real audio silence!)
  const timedWords: WordTiming[] = [];
  let wordStart = 0;
  let timeStart = analysis.speechStartSec;

  for (const anchor of matchedAnchors) {
    const segmentWords = words.slice(wordStart, anchor.afterWordIdx + 1);
    if (segmentWords.length > 0) {
      timedWords.push(
        ...distributeWordsOverSpan(
          segmentWords,
          wordStart,
          timeStart,
          Math.max(timeStart + 0.05, anchor.pauseStartSec),
        ),
      );
    }
    wordStart = anchor.afterWordIdx + 1;
    timeStart = anchor.pauseEndSec;
  }

  if (wordStart < words.length) {
    const tailWords = words.slice(wordStart);
    timedWords.push(
      ...distributeWordsOverSpan(
        tailWords,
        wordStart,
        timeStart,
        Math.max(timeStart + 0.05, analysis.speechEndSec),
      ),
    );
  }

  return {
    text: words.join(' '),
    durationSec: analysis.durationSec,
    speechStartSec: analysis.speechStartSec,
    speechEndSec: analysis.speechEndSec,
    words: timedWords,
  };
}

/**
 * Convenience wrapper for browser Web Audio `AudioBuffer` objects.
 */
export function buildWordTimingsFromAudioBuffer(
  text: string,
  audioBuffer: Pick<AudioBuffer, 'getChannelData' | 'sampleRate' | 'duration' | 'numberOfChannels'>,
): AudioSyncedWordTimeline {
  const ch0 = audioBuffer.getChannelData(0);
  if (audioBuffer.numberOfChannels <= 1) {
    return buildWordTimingsFromPcm(
      text,
      ch0,
      audioBuffer.sampleRate,
      audioBuffer.duration,
    );
  }
  // Mix stereo to mono for speech energy detection
  const ch1 = audioBuffer.getChannelData(1);
  const mono = new Float32Array(ch0.length);
  for (let i = 0; i < ch0.length; i++) {
    mono[i] = (ch0[i] + ch1[i]) * 0.5;
  }
  return buildWordTimingsFromPcm(
    text,
    mono,
    audioBuffer.sampleRate,
    audioBuffer.duration,
  );
}

/**
 * Resolves the active global word index at `elapsedSec` against a real waveform timeline.
 * Holds cleanly at word 0 during leading silence, and holds on the just-spoken word
 * during real internal pauses so the highlight NEVER jumps ahead while the narrator breathes.
 */
export function resolveGlobalWordIndexAtTime(
  timeline: AudioSyncedWordTimeline,
  elapsedSec: number,
): number {
  const {words} = timeline;
  if (words.length === 0) return -1;
  if (elapsedSec <= words[0].startSec) return 0;

  let active = 0;
  for (let i = 0; i < words.length; i++) {
    if (elapsedSec >= words[i].startSec) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Resolves the active global word index from normalized `progress` (0..1) using
 * Turkish/English syllable + punctuation pause weighting (fallback when no audio buffer exists).
 */
/**
 * Like resolveWeightedWordIndexFromProgress, but also returns how far (0..1)
 * the active word itself has been spoken (its trailing pause counts as done).
 */
export function resolveWeightedWordPositionFromProgress(
  words: string[],
  progress: number,
): {index: number; fraction: number} {
  if (words.length === 0) return {index: -1, fraction: 0};
  const clamped = Math.max(0, Math.min(0.9999, progress));
  const parts = words.map((w, idx) => {
    const info = computeWordTimingWeights(w);
    return {
      speak: info.speakWeight,
      total: info.speakWeight + (idx < words.length - 1 ? info.pauseWeight : 0),
    };
  });
  const total = parts.reduce((acc, p) => acc + p.total, 0) || 1;
  const target = clamped * total;

  let running = 0;
  for (let i = 0; i < words.length; i++) {
    const next = running + parts[i].total;
    if (target < next || i === words.length - 1) {
      const fraction =
        parts[i].speak > 0 ? (target - running) / parts[i].speak : 1;
      return {index: i, fraction: Math.max(0, Math.min(1, fraction))};
    }
    running = next;
  }
  return {index: words.length - 1, fraction: 1};
}

export function resolveWeightedWordIndexFromProgress(
  words: string[],
  progress: number,
): number {
  if (words.length === 0) return -1;
  const clamped = Math.max(0, Math.min(0.9999, progress));
  const weights = words.map((w, idx) => {
    const info = computeWordTimingWeights(w);
    return info.speakWeight + (idx < words.length - 1 ? info.pauseWeight : 0);
  });
  const total = weights.reduce((acc, v) => acc + v, 0) || 1;
  const target = clamped * total;

  let running = 0;
  for (let i = 0; i < words.length; i++) {
    running += weights[i];
    if (target < running || i === words.length - 1) {
      return i;
    }
  }
  return words.length - 1;
}

/**
 * Resolves active subtitle chunk and progressive active word index.
 * Uses real waveform-locked word timings whenever `audioTimeline` + `audioElapsedSec`
 * are available; otherwise falls back to syllable/punctuation-weighted progress.
 */
export function resolveSyncedSubtitleState(options: {
  text: string;
  progress: number;
  maxWordsPerChunk?: number;
  audioTimeline?: AudioSyncedWordTimeline | null;
  audioElapsedSec?: number;
}): ActiveSubtitleStateResult {
  const {
    text,
    progress,
    maxWordsPerChunk = 10,
    audioTimeline,
    audioElapsedSec,
  } = options;

  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return {
      words: [],
      activeWordIndex: -1,
      activeWordProgress: 0,
      chunkProgress: 0,
      chunkStartIndex: 0,
    };
  }

  const useAudioTimeline = Boolean(
    audioTimeline &&
      audioTimeline.words.length === words.length &&
      typeof audioElapsedSec === 'number' &&
      Number.isFinite(audioElapsedSec),
  );

  let globalWordIndex: number;
  let activeWordProgress: number;
  if (useAudioTimeline) {
    globalWordIndex = resolveGlobalWordIndexAtTime(audioTimeline!, audioElapsedSec!);
    const timing = audioTimeline!.words[globalWordIndex];
    const span = timing ? Math.max(0.08, timing.endSec - timing.startSec) : 1;
    activeWordProgress = timing
      ? Math.max(0, Math.min(1, (audioElapsedSec! - timing.startSec) / span))
      : 0;
  } else {
    const position = resolveWeightedWordPositionFromProgress(words, progress);
    globalWordIndex = position.index;
    activeWordProgress = position.fraction;
  }

  const chunks = partitionWordsIntoSubtitleChunks(words, maxWordsPerChunk);
  let activeChunk = chunks[0];
  for (const chunk of chunks) {
    if (globalWordIndex >= chunk.startIndex && globalWordIndex < chunk.endIndex) {
      activeChunk = chunk;
      break;
    }
  }

  const localWordIndex = Math.max(
    0,
    Math.min(activeChunk.words.length - 1, globalWordIndex - activeChunk.startIndex),
  );
  const chunkProgress =
    activeChunk.words.length > 0
      ? Math.max(0, Math.min(1, (localWordIndex + 0.5) / activeChunk.words.length))
      : 0;

  return {
    words: activeChunk.words,
    activeWordIndex: localWordIndex,
    activeWordProgress:
      globalWordIndex - activeChunk.startIndex === localWordIndex
        ? activeWordProgress
        : 0,
    chunkProgress,
    chunkStartIndex: activeChunk.startIndex,
  };
}
