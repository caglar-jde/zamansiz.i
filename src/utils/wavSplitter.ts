/**
 * Pure WAV parsing & silence-guided scene splitting utilities.
 *
 * Allows a 5-scene video script to be synthesized in ONE single Gemini TTS
 * request (5x daily quota savings!) and cleanly sliced back into per-scene
 * standalone RIFF WAV clips along the natural inter-paragraph silences.
 */

export interface ParsedWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcmData: Buffer;
}

export interface SceneSplitResult {
  clips: Buffer[];
  splitPointsSec: number[];
  confidence: 'high' | 'fallback';
}

/**
 * Parses a standard PCM RIFF WAV buffer, locating `fmt ` and `data` chunks safely
 * even if metadata chunks appear before `data`.
 */
export function parseWavBuffer(buf: Buffer): ParsedWav | null {
  if (!buf || buf.length < 44) return null;
  if (buf.toString('ascii', 0, 4) !== 'RIFF') return null;
  if (buf.toString('ascii', 8, 12) !== 'WAVE') return null;

  let offset = 12;
  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let foundFmt = false;
  let pcmData: Buffer | null = null;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(buf.length, dataStart + chunkSize);

    if (chunkId === 'fmt ' && dataEnd - dataStart >= 16) {
      const audioFormat = buf.readUInt16LE(dataStart);
      if (audioFormat !== 1) {
        // Non-PCM format cannot be sliced as raw linear PCM
        return null;
      }
      numChannels = buf.readUInt16LE(dataStart + 2);
      sampleRate = buf.readUInt32LE(dataStart + 4);
      bitsPerSample = buf.readUInt16LE(dataStart + 14);
      foundFmt = true;
    } else if (chunkId === 'data') {
      pcmData = buf.subarray(dataStart, dataEnd);
      break;
    }

    // RIFF chunks are word-aligned (padded to even byte boundary)
    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (!foundFmt || !pcmData || pcmData.length === 0 || bitsPerSample !== 16) {
    return null;
  }

  return {sampleRate, numChannels, bitsPerSample, pcmData};
}

/**
 * Encodes 16-bit PCM bytes into a standard standalone RIFF WAV buffer.
 */
export function encodePcmToWav(
  pcmData: Buffer,
  sampleRate: number,
  numChannels = 1,
  bitsPerSample = 16,
): Buffer {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0, 4, 'ascii');
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8, 4, 'ascii');
  header.write('fmt ', 12, 4, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // Linear PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 4, 'ascii');
  header.writeUInt32LE(pcmData.length, 40);

  return Buffer.concat([header, pcmData]);
}

/**
 * Ensures any Gemini TTS audio payload is a valid standalone RIFF WAV buffer.
 * - Gemini 3.8 TTS unary calls already include a 44-byte RIFF WAV header.
 * - Gemini 2.5 Preview TTS returns raw linear PCM (`audio/L16;codec=pcm;rate=24000`)
 *   which must be wrapped with a standard 44-byte WAV header for browsers & splitting.
 */
export function ensureWavBuffer(rawBuffer: Buffer, mimeType?: string): Buffer {
  if (
    rawBuffer.length >= 44 &&
    rawBuffer.toString('ascii', 0, 4) === 'RIFF' &&
    rawBuffer.toString('ascii', 8, 12) === 'WAVE'
  ) {
    return rawBuffer;
  }
  const rateMatch = /rate=(\d+)/i.exec(mimeType ?? '');
  const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
  return encodePcmToWav(rawBuffer, sampleRate, 1, 16);
}

/**
 * Computes spoken duration weights from scene texts (characters + punctuation pause weight).
 */
export function computeTextWeights(texts: string[]): number[] {
  return texts.map((raw) => {
    const clean = raw.trim();
    const charWeight = Math.max(12, clean.length);
    const strongPauses = (clean.match(/[.!?…]/g) ?? []).length * 10;
    const softPauses = (clean.match(/[,;:—–-]/g) ?? []).length * 4;
    return charWeight + strongPauses + softPauses;
  });
}

/**
 * Applies a short 10ms linear fade-in/out to prevent clicks at splice boundaries.
 */
function applyMicroFades(
  pcmSlice: Buffer,
  sampleRate: number,
  numChannels: number,
): Buffer {
  const copy = Buffer.from(pcmSlice);
  const bytesPerFrame = numChannels * 2;
  const totalFrames = Math.floor(copy.length / bytesPerFrame);
  const fadeFrames = Math.min(Math.floor(sampleRate * 0.012), Math.floor(totalFrames / 4));
  if (fadeFrames <= 1) return copy;

  for (let f = 0; f < fadeFrames; f++) {
    const gainIn = f / fadeFrames;
    const gainOut = (fadeFrames - f) / fadeFrames;
    const endFrame = totalFrames - 1 - f;

    for (let ch = 0; ch < numChannels; ch++) {
      const idxIn = (f * numChannels + ch) * 2;
      const sampleIn = copy.readInt16LE(idxIn);
      copy.writeInt16LE(Math.round(sampleIn * gainIn), idxIn);

      const idxOut = (endFrame * numChannels + ch) * 2;
      const sampleOut = copy.readInt16LE(idxOut);
      copy.writeInt16LE(Math.round(sampleOut * gainOut), idxOut);
    }
  }
  return copy;
}

/**
 * Formats multiple scene voiceovers into one clean paragraph-separated script
 * with explicit silence instructions so Gemini TTS renders all scenes in 1 call.
 */
export function buildBatchedTtsScript(sceneTexts: string[]): string {
  return sceneTexts
    .map((t) => t.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
    .join('\n\n...\n\n');
}

/**
 * Splits a combined multi-scene WAV buffer into `sceneTexts.length` individual
 * standalone WAV buffers by locating the deepest silence valleys around each
 * character-weighted expected boundary.
 */
export function splitWavIntoScenes(
  wavBuffer: Buffer,
  sceneTexts: string[],
): SceneSplitResult | null {
  const count = sceneTexts.length;
  if (count <= 0) return null;
  if (count === 1) {
    return {clips: [wavBuffer], splitPointsSec: [], confidence: 'high'};
  }

  const parsed = parseWavBuffer(wavBuffer);
  if (!parsed) return null;

  const {sampleRate, numChannels, bitsPerSample, pcmData} = parsed;
  const bytesPerFrame = numChannels * (bitsPerSample / 8);
  const totalFrames = Math.floor(pcmData.length / bytesPerFrame);
  const totalSec = totalFrames / sampleRate;

  // Must have at least 0.6s per scene on average to split reliably
  if (totalSec < count * 0.6) {
    return null;
  }

  // Compute 20ms RMS envelope
  const windowSec = 0.02;
  const framesPerWin = Math.max(1, Math.floor(sampleRate * windowSec));
  const numWins = Math.floor(totalFrames / framesPerWin);
  if (numWins < count * 10) return null;

  const rms = new Float32Array(numWins);
  let peakRms = 0;
  for (let w = 0; w < numWins; w++) {
    const startFrame = w * framesPerWin;
    const endFrame = Math.min(totalFrames, startFrame + framesPerWin);
    let sumSq = 0;
    let n = 0;
    for (let f = startFrame; f < endFrame; f += 2) {
      const sample = pcmData.readInt16LE(f * bytesPerFrame) / 32768;
      sumSq += sample * sample;
      n++;
    }
    const val = n > 0 ? Math.sqrt(sumSq / n) : 0;
    rms[w] = val;
    if (val > peakRms) peakRms = val;
  }

  if (peakRms < 0.01) return null;

  const silenceThreshold = Math.max(0.008, peakRms * 0.09);

  // Locate active speech bounds (ignoring leading/trailing dead air)
  let firstSpeechWin = 0;
  while (firstSpeechWin < numWins - 1 && rms[firstSpeechWin] < silenceThreshold) {
    firstSpeechWin++;
  }
  let lastSpeechWin = numWins - 1;
  while (lastSpeechWin > firstSpeechWin && rms[lastSpeechWin] < silenceThreshold) {
    lastSpeechWin--;
  }

  const speechStartSec = Math.max(0, firstSpeechWin * windowSec - 0.12);
  const speechEndSec = Math.min(totalSec, (lastSpeechWin + 1) * windowSec + 0.15);
  const activeSpanSec = speechEndSec - speechStartSec;
  if (activeSpanSec < count * 0.5) return null;

  // Detect contiguous silence valleys (>= 140ms) inside active span
  interface SilenceValley {
    centerSec: number;
    durationSec: number;
    avgRms: number;
  }
  const valleys: SilenceValley[] = [];
  let inSilence = false;
  let silStart = 0;
  let silRmsSum = 0;

  for (let w = firstSpeechWin; w <= lastSpeechWin; w++) {
    if (rms[w] <= silenceThreshold) {
      if (!inSilence) {
        inSilence = true;
        silStart = w;
        silRmsSum = rms[w];
      } else {
        silRmsSum += rms[w];
      }
    } else if (inSilence) {
      const lenWins = w - silStart;
      const durSec = lenWins * windowSec;
      if (durSec >= 0.14) {
        valleys.push({
          centerSec: ((silStart + w) / 2) * windowSec,
          durationSec: durSec,
          avgRms: silRmsSum / lenWins,
        });
      }
      inSilence = false;
    }
  }

  // Expected cumulative split times from text weights
  const weights = computeTextWeights(sceneTexts);
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const expectedSplits: number[] = [];
  let accWeight = 0;
  for (let i = 0; i < count - 1; i++) {
    accWeight += weights[i];
    expectedSplits.push(speechStartSec + (accWeight / totalWeight) * activeSpanSec);
  }

  const splitPointsSec: number[] = [];
  let matchedClearValleys = 0;
  let prevSplitSec = speechStartSec;

  for (let k = 0; k < expectedSplits.length; k++) {
    const targetSec = expectedSplits[k];
    const remainingScenes = count - 1 - k;
    const minSec = prevSplitSec + 0.7;
    const maxSec = speechEndSec - remainingScenes * 0.7;
    const searchRadius = Math.max(1.4, activeSpanSec * 0.18);
    const windowLow = Math.max(minSec, targetSec - searchRadius);
    const windowHigh = Math.min(maxSec, targetSec + searchRadius);

    // Pick best silence valley within [windowLow, windowHigh]
    let bestValley: SilenceValley | null = null;
    let bestScore = -Infinity;

    for (const v of valleys) {
      if (v.centerSec < windowLow || v.centerSec > windowHigh) continue;
      const distPenalty = Math.abs(v.centerSec - targetSec) / searchRadius;
      // Favor longer, quieter silence pauses closer to proportional text boundary
      const durBonus = Math.min(1.6, v.durationSec * 2.1);
      const quietBonus = Math.max(0, 1 - v.avgRms / silenceThreshold) * 0.45;
      const score = durBonus + quietBonus - distPenalty * 1.15;
      if (score > bestScore) {
        bestScore = score;
        bestValley = v;
      }
    }

    if (bestValley) {
      splitPointsSec.push(bestValley.centerSec);
      prevSplitSec = bestValley.centerSec;
      matchedClearValleys++;
    } else {
      // Fallback: find lowest-energy 100ms sliding window near targetSec
      const lowWin = Math.max(1, Math.floor(windowLow / windowSec));
      const highWin = Math.min(numWins - 2, Math.floor(windowHigh / windowSec));
      let minWin = Math.min(highWin, Math.max(lowWin, Math.round(targetSec / windowSec)));
      let minEnergy = Infinity;

      for (let w = lowWin; w <= highWin; w++) {
        const localAvg =
          (rms[Math.max(0, w - 2)] +
            rms[Math.max(0, w - 1)] +
            rms[w] +
            rms[Math.min(numWins - 1, w + 1)] +
            rms[Math.min(numWins - 1, w + 2)]) /
          5;
        const distNorm = Math.abs(w * windowSec - targetSec) / searchRadius;
        const weightedEnergy = localAvg * (1 + distNorm * 0.6);
        if (weightedEnergy < minEnergy) {
          minEnergy = weightedEnergy;
          minWin = w;
        }
      }

      const cutSec = minWin * windowSec;
      splitPointsSec.push(cutSec);
      prevSplitSec = cutSec;
    }
  }

  // Slice PCM into N standalone WAV clips
  const boundaries = [speechStartSec, ...splitPointsSec, speechEndSec];
  const clips: Buffer[] = [];

  for (let i = 0; i < count; i++) {
    const startSec = Math.max(0, boundaries[i]);
    const endSec = Math.min(totalSec, boundaries[i + 1]);
    const startFrame = Math.floor(startSec * sampleRate);
    const endFrame = Math.min(totalFrames, Math.ceil(endSec * sampleRate));

    if (endFrame - startFrame < sampleRate * 0.25) {
      return null;
    }

    const rawSlice = pcmData.subarray(
      startFrame * bytesPerFrame,
      endFrame * bytesPerFrame,
    );
    const fadedSlice = applyMicroFades(rawSlice, sampleRate, numChannels);
    clips.push(encodePcmToWav(fadedSlice, sampleRate, numChannels, bitsPerSample));
  }

  return {
    clips,
    splitPointsSec,
    confidence:
      matchedClearValleys >= Math.max(1, expectedSplits.length - 1)
        ? 'high'
        : 'fallback',
  };
}

function measureActiveRms16(pcm: Buffer, numChannels: number): number {
  const bytesPerFrame = numChannels * 2;
  const totalFrames = Math.floor(pcm.length / bytesPerFrame);
  if (totalFrames <= 0) return 0;

  let sumSq = 0;
  let activeCount = 0;
  for (let f = 0; f < totalFrames; f++) {
    const sample = pcm.readInt16LE(f * bytesPerFrame) / 32768;
    const abs = Math.abs(sample);
    if (abs >= 0.012) {
      sumSq += sample * sample;
      activeCount++;
    }
  }
  if (activeCount < 32) {
    // Fallback to whole-clip RMS
    sumSq = 0;
    for (let f = 0; f < totalFrames; f++) {
      const sample = pcm.readInt16LE(f * bytesPerFrame) / 32768;
      sumSq += sample * sample;
    }
    return Math.sqrt(sumSq / totalFrames);
  }
  return Math.sqrt(sumSq / activeCount);
}

function trimEdgeSilence16(
  pcm: Buffer,
  sampleRate: number,
  numChannels: number,
  options: {trimLeading?: boolean; trimTrailing?: boolean; keepPadSec?: number},
): Buffer {
  const bytesPerFrame = numChannels * 2;
  const totalFrames = Math.floor(pcm.length / bytesPerFrame);
  if (totalFrames <= 0) return pcm;

  const threshold = 0.012;
  const padFrames = Math.floor(sampleRate * (options.keepPadSec ?? 0.04));

  let startFrame = 0;
  if (options.trimLeading) {
    while (startFrame < totalFrames - 1) {
      const sample = Math.abs(pcm.readInt16LE(startFrame * bytesPerFrame) / 32768);
      if (sample >= threshold) break;
      startFrame++;
    }
    startFrame = Math.max(0, startFrame - padFrames);
  }

  let endFrame = totalFrames;
  if (options.trimTrailing) {
    let idx = totalFrames - 1;
    while (idx > startFrame) {
      const sample = Math.abs(pcm.readInt16LE(idx * bytesPerFrame) / 32768);
      if (sample >= threshold) break;
      idx--;
    }
    endFrame = Math.min(totalFrames, idx + 1 + padFrames);
  }

  if (endFrame <= startFrame) return pcm;
  return pcm.subarray(startFrame * bytesPerFrame, endFrame * bytesPerFrame);
}

function scalePcm16(pcm: Buffer, gain: number): Buffer {
  const out = Buffer.allocUnsafe(pcm.length);
  for (let i = 0; i + 1 < pcm.length; i += 2) {
    const val = Math.round(pcm.readInt16LE(i) * gain);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, val)), i);
  }
  return out;
}

/**
 * Splices a normal-spoken lead WAV clip + a brief dramatic breath pause +
 * an intimate whispered closing phrase WAV clip into one seamless RIFF WAV.
 * Balances the whisper clip's loudness gently below the lead clip so the drop
 * into whisper is unmistakable without ever blasting at the start.
 */
export function concatLeadAndWhisperWav(
  leadWav: Buffer,
  whisperWav: Buffer,
  options?: {
    pauseSec?: number;
    whisperTargetRmsRatio?: number;
  },
): Buffer | null {
  const lead = parseWavBuffer(leadWav);
  const whisper = parseWavBuffer(whisperWav);
  if (!lead || !whisper) return null;
  if (
    lead.sampleRate !== whisper.sampleRate ||
    lead.numChannels !== whisper.numChannels ||
    lead.bitsPerSample !== 16 ||
    whisper.bitsPerSample !== 16
  ) {
    return null;
  }

  const sampleRate = lead.sampleRate;
  const numChannels = lead.numChannels;
  const bytesPerFrame = numChannels * 2;
  const pauseSec = Math.max(0.12, Math.min(0.8, options?.pauseSec ?? 0.32));
  const targetRatio = Math.max(
    0.4,
    Math.min(0.82, options?.whisperTargetRmsRatio ?? 0.62),
  );

  const trimmedLead = applyMicroFades(
    trimEdgeSilence16(lead.pcmData, sampleRate, numChannels, {
      trimLeading: false,
      trimTrailing: true,
      keepPadSec: 0.04,
    }),
    sampleRate,
    numChannels,
  );
  const trimmedWhisperRaw = trimEdgeSilence16(
    whisper.pcmData,
    sampleRate,
    numChannels,
    {
      trimLeading: true,
      trimTrailing: false,
      keepPadSec: 0.03,
    },
  );

  const leadRms = measureActiveRms16(trimmedLead, numChannels);
  const whisperRms = measureActiveRms16(trimmedWhisperRaw, numChannels);

  let whisperGain = 0.72;
  if (leadRms > 0.01 && whisperRms > 0.005) {
    const desiredGain = (leadRms * targetRatio) / whisperRms;
    whisperGain = Math.max(0.45, Math.min(0.88, desiredGain));
  }

  const scaledWhisper = applyMicroFades(
    scalePcm16(trimmedWhisperRaw, whisperGain),
    sampleRate,
    numChannels,
  );

  const pauseFrames = Math.floor(sampleRate * pauseSec);
  const pauseBuf = Buffer.alloc(pauseFrames * bytesPerFrame, 0);

  const mergedPcm = Buffer.concat([trimmedLead, pauseBuf, scaledWhisper]);
  return encodePcmToWav(mergedPcm, sampleRate, numChannels, 16);
}
