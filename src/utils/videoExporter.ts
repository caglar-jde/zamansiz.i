import * as Mp4Muxer from 'mp4-muxer';
import * as WebmMuxer from 'webm-muxer';
import {
  drawBrandCardFrame,
  ZAMANSIZ_BRAND_LOGO_URL,
} from './brandCardRenderer';
import {
  detectAudioPeakStartOffset,
  isPreTrimmedMusicUrl,
  getBarDurationSec,
  scheduleDarkwaveBars,
  type DarkwaveSynthOptions,
} from './darkwaveSynth';
import {
  buildVideoTimeline,
  computeMusicEnvelopePoints,
  DEFAULT_INTRO_DURATION_SEC,
  DEFAULT_OUTRO_DURATION_SEC,
  resolveTimelineSegmentAt,
  type TimelineSegment,
} from './playbackTimeline';
import {parseApiJsonResponse} from './safeFetchJson';
import {
  drawAmbientParticles,
  drawAnimatedSketchScene,
  drawWatercolorGlow,
  isDarkVisualDensity,
  THEME_PALETTES,
  type ThemeCategory,
  type VisualDensity,
} from './sketchRenderer';
import type {SceneMood, SceneSetting} from './sceneVisuals';
import {getFaceParams, inferSceneEmotion} from './characterEmotion';
import {
  buildWordTimingsFromAudioBuffer,
  resolveSyncedSubtitleState,
  type AudioSyncedWordTimeline,
} from './subtitleTiming';

export interface ExportSceneInput {
  id: number;
  image: string;
  caption: string;
  captionSecondary?: string;
  voiceover?: string;
  durationSec: number;
  audioDataUrl?: string;
  pose?: string;
  prop?: string;
  setting?: SceneSetting;
  companion?: boolean;
  mood?: SceneMood;
}

export interface VideoExportOptions {
  scenes: ExportSceneInput[];
  voiceMode: 'ai' | 'own' | 'none';
  ownAudioUrl?: string;
  voiceVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  synthOptions: DarkwaveSynthOptions;
  showCaptions: boolean;
  category?: ThemeCategory;
  visualDensity?: VisualDensity;
  languageMode?: 'tr' | 'en' | 'bilingual';
  videoTitle?: string;
  brandHandle?: string;
  includeIntroOutro?: boolean;
  introDurationSec?: number;
  outroDurationSec?: number;
  whisperFinalScene?: boolean;
  brandLogoUrl?: string;
  onProgress?: (percent: number) => void;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function decodeAudioUrl(
  ctx: AudioContext,
  url: string,
): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  } catch {
    return null;
  }
}

interface WrappedWordLine {
  words: string[];
  width: number;
}

function wrapWordsIntoLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): WrappedWordLine[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: WrappedWordLine[] = [];
  let currentWords: string[] = [];

  for (const word of words) {
    const candidate = [...currentWords, word].join(' ');
    if (ctx.measureText(candidate).width <= maxWidth || currentWords.length === 0) {
      currentWords.push(word);
    } else {
      lines.push({
        words: currentWords,
        width: ctx.measureText(currentWords.join(' ')).width,
      });
      currentWords = [word];
    }
  }
  if (currentWords.length > 0) {
    lines.push({
      words: currentWords,
      width: ctx.measureText(currentWords.join(' ')).width,
    });
  }
  return lines;
}

/**
 * Splits long spoken voiceover text into balanced 1–2 line subtitle chunks
 * weighted by syllable/punctuation timing (or real decoded audio waveform timings)
 * so spoken karaoke stays large, crisp, and locked to the narrator inside phone safe zones.
 */
export function getActiveSubtitleChunk(
  text: string,
  progress: number,
  maxWordsPerChunk = 10,
  audioOptions?: {
    audioTimeline?: AudioSyncedWordTimeline | null;
    audioElapsedSec?: number;
  },
): {chunkText: string; chunkProgress: number; chunkStartIndex: number} {
  const state = resolveSyncedSubtitleState({
    text,
    progress,
    maxWordsPerChunk,
    audioTimeline: audioOptions?.audioTimeline,
    audioElapsedSec: audioOptions?.audioElapsedSec,
  });
  return {
    chunkText: state.words.join(' '),
    chunkProgress: state.chunkProgress,
    chunkStartIndex: state.chunkStartIndex,
  };
}

export interface ActiveSubtitleState {
  words: string[];
  activeWordIndex: number;
  /** How far the active word has been spoken (0..1), for the karaoke fill */
  activeWordProgress: number;
  chunkProgress: number;
  chunkStartIndex: number;
}

/**
 * Resolves the active 1-2 line chunk and progressive word index for synchronized narration/caption display.
 * When `audioTimeline` + `audioElapsedSec` are provided, word highlighting locks directly to the
 * real decoded audio waveform onset, internal breath pauses, and speech offset.
 */
export function getActiveSubtitleState(
  text: string,
  progress: number,
  maxWordsPerChunk = 10,
  audioOptions?: {
    audioTimeline?: AudioSyncedWordTimeline | null;
    audioElapsedSec?: number;
  },
): ActiveSubtitleState {
  return resolveSyncedSubtitleState({
    text,
    progress,
    maxWordsPerChunk,
    audioTimeline: audioOptions?.audioTimeline,
    audioElapsedSec: audioOptions?.audioElapsedSec,
  });
}

const KARAOKE_SUNG_LIGHT = '#A27529';
const KARAOKE_SUNG_DARK = '#D6A954';

/** Soft width of the karaoke fill edge, as a share of the word width */
const KARAOKE_EDGE = 0.18;

function easeKaraoke(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Horizontal gradient that paints a word gold up to `progress` with a soft
 * edge, leaving the rest in the resting text colour.
 */
function createKaraokeGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  progress: number,
  sungColor: string,
  restColor: string,
): CanvasGradient {
  const p = easeKaraoke(progress) * (1 + KARAOKE_EDGE);
  const gradient = ctx.createLinearGradient(x, 0, x + Math.max(1, width), 0);
  gradient.addColorStop(0, p > 0 ? sungColor : restColor);
  gradient.addColorStop(Math.max(0, Math.min(1, p - KARAOKE_EDGE)), sungColor);
  gradient.addColorStop(Math.max(0, Math.min(1, p)), restColor);
  gradient.addColorStop(1, p >= 1 + KARAOKE_EDGE - 1e-6 ? sungColor : restColor);
  return gradient;
}

/**
 * Draws the synchronized screen + voiceover subtitle block with progressive
 * Matte Antique Gold (#B8893A) active word highlighting.
 */
function drawSyncedGoldSubtitleBlock(options: {
  ctx: CanvasRenderingContext2D;
  text: string;
  centerX: number;
  startY: number;
  maxWidth: number;
  lineHeight: number;
  font: string;
  speechProgress: number;
  audioElapsedSec?: number;
  audioTimeline?: AudioSyncedWordTimeline | null;
  sceneElapsed: number;
  isDarkBg: boolean;
  maxLines?: number;
}) {
  const {
    ctx,
    text,
    centerX,
    startY,
    maxWidth,
    lineHeight,
    font,
    speechProgress,
    audioElapsedSec,
    audioTimeline,
    sceneElapsed,
    isDarkBg,
    maxLines = 3,
  } = options;

  const trimmed = text.trim();
  if (!trimmed) return 0;

  const {
    words: chunkWords,
    activeWordIndex,
    activeWordProgress,
  } = getActiveSubtitleState(
    trimmed,
    speechProgress,
    10,
    {audioTimeline, audioElapsedSec},
  );
  const chunkText = chunkWords.join(' ');
  if (!chunkText) return 0;

  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  const lines = wrapWordsIntoLines(ctx, chunkText, maxWidth).slice(0, maxLines);
  const spaceW = ctx.measureText(' ').width;
  const rawFade = Math.max(0, Math.min(1, sceneElapsed / 0.45));
  const fadeAlpha = rawFade * rawFade * (3 - 2 * rawFade);
  const slideOffset = (1 - fadeAlpha) * 6;

  ctx.globalAlpha = fadeAlpha;

  let runningWordIdx = 0;
  lines.forEach((line, lineIdx) => {
    const lineW =
      line.words.reduce((acc, w) => acc + ctx.measureText(w).width, 0) +
      Math.max(0, line.words.length - 1) * spaceW;
    let cursorX = centerX - lineW / 2;
    const lineY = startY + slideOffset + lineIdx * lineHeight;

    line.words.forEach((word) => {
      const wordW = ctx.measureText(word).width;
      const isCurrentWord = runningWordIdx === activeWordIndex;
      const isSpokenWord = runningWordIdx < activeWordIndex;
      const sungColor = isDarkBg ? KARAOKE_SUNG_DARK : KARAOKE_SUNG_LIGHT;
      const restColor = isDarkBg ? '#F5F0E6' : '#221F1C';

      ctx.shadowColor = isDarkBg
        ? 'rgba(0, 0, 0, 0.72)'
        : 'rgba(245, 240, 230, 0.85)';
      ctx.shadowBlur = 8;

      if (isCurrentWord) {
        // Karaoke fill: gold flows across the letters left to right with a soft edge
        ctx.fillStyle = createKaraokeGradient(
          ctx,
          cursorX,
          wordW,
          activeWordProgress,
          sungColor,
          restColor,
        );
      } else if (isSpokenWord) {
        ctx.fillStyle = sungColor;
      } else {
        ctx.fillStyle = restColor;
      }

      ctx.fillText(word, cursorX, lineY);
      cursorX += wordW + spaceW;
      runningWordIdx += 1;
    });
  });

  // Gentle Matte Antique Gold accent rule beneath active caption
  const totalH = lines.length * lineHeight;
  ctx.shadowColor = '#B8893A';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#B8893A';
  const ruleW = Math.min(116, 48 + Math.min(1, speechProgress) * 68);
  ctx.fillRect(centerX - ruleW / 2, startY + totalH + 10, ruleW, 3);

  ctx.restore();
  return totalH + 16;
}

export function encodeAudioBufferToWavBytes(audioBuffer: AudioBuffer): Uint8Array {
  const numChannels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const sampleRate = audioBuffer.sampleRate;
  const numFrames = audioBuffer.length;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      out[offset + i] = s.charCodeAt(i);
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numChannels; ch++) {
    channels.push(audioBuffer.getChannelData(ch));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      view.setInt16(
        offset,
        sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767),
        true,
      );
      offset += 2;
    }
  }
  return out;
}

export function packDeterministicAvBundle(params: {
  videoExt: 'mp4' | 'webm';
  videoBytes: Uint8Array;
  audioBytes: Uint8Array;
  durationSec: number;
}): Blob {
  const metaBytes = new TextEncoder().encode(
    JSON.stringify({
      videoExt: params.videoExt,
      videoBytes: params.videoBytes.byteLength,
      audioBytes: params.audioBytes.byteLength,
      durationSec: Number(params.durationSec.toFixed(3)),
    }),
  );
  const packed = new Uint8Array(
    4 + metaBytes.byteLength + params.videoBytes.byteLength + params.audioBytes.byteLength,
  );
  const view = new DataView(packed.buffer);
  view.setUint32(0, metaBytes.byteLength, false);
  packed.set(metaBytes, 4);
  packed.set(params.videoBytes, 4 + metaBytes.byteLength);
  packed.set(params.audioBytes, 4 + metaBytes.byteLength + params.videoBytes.byteLength);
  return new Blob([packed], {type: 'application/x-zamansiz-av'});
}

export async function transcodeVideoBlobToMp4(
  inputBlob: Blob,
  durationSec?: number,
): Promise<Blob> {
  const headers: Record<string, string> = {
    'Content-Type': inputBlob.type || 'video/webm',
  };
  if (durationSec && Number.isFinite(durationSec) && durationSec > 0) {
    headers['X-Video-Duration-Sec'] = durationSec.toFixed(3);
  }
  const resp = await fetch('/api/export-mp4', {
    method: 'POST',
    headers,
    body: inputBlob,
  });
  if (!resp.ok) {
    const errPayload = await parseApiJsonResponse<{error?: string}>(
      resp,
      'Video yüksek çözünürlüklü MP4 formatına dönüştürülemedi.',
    ).catch(() => ({} as {error?: string}));
    throw new Error(
      errPayload.error ||
        'Video yüksek çözünürlüklü MP4 formatına dönüştürülemedi.',
    );
  }
  const mp4Blob = await resp.blob();
  if (mp4Blob.size < 1024) {
    throw new Error('Oluşturulan MP4 dosyası geçersiz boyutta.');
  }
  return mp4Blob.type === 'video/mp4'
    ? mp4Blob
    : new Blob([mp4Blob], {type: 'video/mp4'});
}

export async function exportVerticalMp4Video(
  options: VideoExportOptions,
): Promise<Blob> {
  const {
    scenes,
    voiceMode,
    ownAudioUrl,
    voiceVolume,
    musicEnabled,
    musicVolume,
    synthOptions,
    showCaptions,
    category = 'hayat_dersi',
    visualDensity = 'dynamic',
    languageMode = 'tr',
    videoTitle = '',
    brandHandle = '@zamansiz.i',
    includeIntroOutro = true,
    introDurationSec = DEFAULT_INTRO_DURATION_SEC,
    outroDurationSec = DEFAULT_OUTRO_DURATION_SEC,
    whisperFinalScene = true,
    brandLogoUrl = ZAMANSIZ_BRAND_LOGO_URL,
    onProgress,
  } = options;

  const palette = THEME_PALETTES[category] ?? THEME_PALETTES.hayat_dersi;
  const isDarkTheme = isDarkVisualDensity(visualDensity);

  // Logical 9:16 design coordinates (720x1280) backed by true Full HD 1080x1920 canvas pixels
  const width = 720;
  const height = 1280;
  const EXPORT_SCALE = 1.5;
  const pixelWidth = Math.round(width * EXPORT_SCALE); // 1080
  const pixelHeight = Math.round(height * EXPORT_SCALE); // 1920
  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  const canvasCtx = canvas.getContext('2d');
  if (!canvasCtx) {
    throw new Error('Canvas 2D bağlamı oluşturulamadı.');
  }
  canvasCtx.setTransform(EXPORT_SCALE, 0, 0, EXPORT_SCALE, 0, 0);

  const [images, brandLogoImg] = await Promise.all([
    Promise.all(scenes.map((s) => loadImage(s.image))),
    loadImage(brandLogoUrl),
  ]);

  const sceneEmotions = scenes.map((sc, i) =>
    inferSceneEmotion({
      text: (sc.voiceover && sc.voiceover.trim()) || sc.caption,
      mood: sc.mood,
      isFinalScene: i === scenes.length - 1,
    }),
  );

  const decodeCtx = new AudioContext();
  try {
    const sceneBuffers: Array<AudioBuffer | null> =
      voiceMode === 'ai'
        ? await Promise.all(
            scenes.map((s) =>
              s.audioDataUrl ? decodeAudioUrl(decodeCtx, s.audioDataUrl) : Promise.resolve(null),
            ),
          )
        : scenes.map(() => null);

    // Precompute waveform-locked word timelines for every scene with audio so
    // exported captions & gold highlights stay 1:1 synced even on slow/paused delivery.
    const sceneWordTimings: Array<AudioSyncedWordTimeline | null> = scenes.map(
      (scene, idx) => {
        const buf = sceneBuffers[idx];
        const syncedText = (scene.voiceover && scene.voiceover.trim()) || scene.caption;
        if (!buf || !syncedText.trim()) return null;
        return buildWordTimingsFromAudioBuffer(syncedText, buf);
      },
    );

    const ownBuffer =
      voiceMode === 'own' && ownAudioUrl
        ? await decodeAudioUrl(decodeCtx, ownAudioUrl)
        : null;

    const externalMusicBuffer =
      musicEnabled && musicVolume > 0 && synthOptions.externalAudioUrl
        ? await decodeAudioUrl(decodeCtx, synthOptions.externalAudioUrl)
        : null;

    const baseSceneDurations = scenes.map((scene, idx) => {
      const buf = sceneBuffers[idx];
      if (buf) {
        return Math.max(4.5, buf.duration + 0.9);
      }
      return scene.durationSec;
    });

    const scenesSum = baseSceneDurations.reduce((acc, d) => acc + d, 0);
    if (ownBuffer && ownBuffer.duration > scenesSum && scenes.length > 0) {
      const extraPerScene = (ownBuffer.duration - scenesSum) / scenes.length;
      for (let i = 0; i < baseSceneDurations.length; i++) {
        baseSceneDurations[i] += extraPerScene;
      }
    }

    const timeline = buildVideoTimeline({
      scenes: scenes.map((s, idx) => ({
        id: s.id,
        durationSec: baseSceneDurations[idx],
      })),
      includeIntroOutro,
      introDurationSec,
      outroDurationSec,
    });
    const totalDuration = timeline.totalDurationSec;

    const envelopePoints = computeMusicEnvelopePoints({
      timeline,
      baseMusicVolume: musicVolume,
      musicEnabled,
    });

    const scheduleExportAudioGraph = (
      ctx: BaseAudioContext,
      targetDest: AudioNode,
      startTime: number,
    ) => {
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(voiceVolume, startTime);
      voiceGain.connect(targetDest);

      const musicGain = ctx.createGain();
      musicGain.connect(targetDest);

      if (musicEnabled && musicVolume > 0 && envelopePoints.length > 0) {
        musicGain.gain.setValueAtTime(envelopePoints[0].gain, startTime);
        for (let p = 1; p < envelopePoints.length; p++) {
          const pt = envelopePoints[p];
          musicGain.gain.linearRampToValueAtTime(
            Math.max(0.0001, pt.gain),
            startTime + pt.timeOffsetSec,
          );
        }

        if (externalMusicBuffer) {
          const extSource = ctx.createBufferSource();
          extSource.buffer = externalMusicBuffer;
          extSource.loop = true;
          const peakOffset =
            synthOptions.startAtPeak !== false &&
            !isPreTrimmedMusicUrl(synthOptions.externalAudioUrl)
              ? detectAudioPeakStartOffset(externalMusicBuffer)
              : 0;
          const safeOffset =
            peakOffset > 0 && peakOffset < externalMusicBuffer.duration - 8
              ? peakOffset
              : 0;
          if (safeOffset > 0) {
            extSource.loopStart = safeOffset;
            extSource.loopEnd = Math.max(
              safeOffset + 12,
              externalMusicBuffer.duration - 1.2,
            );
          }
          extSource.connect(musicGain);
          extSource.start(startTime, safeOffset);
          extSource.stop(startTime + totalDuration + 0.5);
        } else {
          const barSec = getBarDurationSec(
            synthOptions.genre ?? 'darkwave',
            synthOptions.bpm,
          );
          const barCount = Math.ceil((totalDuration + 1.5) / barSec);
          scheduleDarkwaveBars(ctx, musicGain, startTime, barCount, synthOptions);
        }
      } else {
        musicGain.gain.setValueAtTime(0, startTime);
      }

      if (voiceMode === 'ai') {
        timeline.segments.forEach((seg) => {
          if (seg.kind !== 'scene' || seg.sceneIndex === undefined) return;
          const buf = sceneBuffers[seg.sceneIndex];
          if (!buf) return;
          const source = ctx.createBufferSource();
          source.buffer = buf;
          const clipStartAt = startTime + seg.startSec + 0.25;
          // Scene 05 normal-lead + whispered-closing-phrase contrast is baked cleanly
          // into the synthesized clip itself, so voiceGain stays steady with zero spike.
          source.connect(voiceGain);
          source.start(clipStartAt);
        });
      } else if (voiceMode === 'own' && ownBuffer) {
        const source = ctx.createBufferSource();
        source.buffer = ownBuffer;
        source.connect(voiceGain);
        const narrationStart = timeline.introEndSec;
        source.start(startTime + narrationStart + 0.2);
        if (timeline.outroStartSec !== null) {
          source.stop(startTime + timeline.outroStartSec);
        }
      }
    };

    const outgoingCanvas = document.createElement('canvas');
    outgoingCanvas.width = pixelWidth;
    outgoingCanvas.height = pixelHeight;
    const outgoingCtx = outgoingCanvas.getContext('2d');

    const incomingCanvas = document.createElement('canvas');
    incomingCanvas.width = pixelWidth;
    incomingCanvas.height = pixelHeight;
    const incomingCtx = incomingCanvas.getContext('2d');

    const smootherstep = (t: number) => {
      const c = Math.max(0, Math.min(1, t));
      return c * c * c * (c * (c * 6 - 15) + 10);
    };

    const lastScene = scenes[scenes.length - 1];
    const closingQuote =
      (lastScene?.voiceover?.trim() || lastScene?.caption?.trim()) ?? videoTitle;

    const resetCanvasState = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.globalAlpha = 1;
      targetCtx.globalCompositeOperation = 'source-over';
      targetCtx.shadowBlur = 0;
      targetCtx.shadowColor = 'transparent';
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
      targetCtx.clearRect(0, 0, pixelWidth, pixelHeight);
      targetCtx.setTransform(EXPORT_SCALE, 0, 0, EXPORT_SCALE, 0, 0);
    };

    const renderSegmentVisual = (
      targetCtx: CanvasRenderingContext2D,
      seg: TimelineSegment,
      segProgress: number,
      globalElapsed: number,
      extraScale = 1,
      extraPanY = 0,
    ) => {
      resetCanvasState(targetCtx);
      if (seg.kind === 'intro' || seg.kind === 'outro') {
        targetCtx.save();
        if (extraScale !== 1 || extraPanY !== 0) {
          targetCtx.translate(width / 2, height / 2 + extraPanY);
          targetCtx.scale(extraScale, extraScale);
          targetCtx.translate(-width / 2, -height / 2);
        }
        drawBrandCardFrame(targetCtx, {
          kind: seg.kind,
          width,
          height,
          logoImg: brandLogoImg,
          videoTitle,
          closingQuote,
          category,
          density: visualDensity,
          languageMode,
          segmentProgress: segProgress,
          timeSec: globalElapsed,
        });
        targetCtx.restore();
        return;
      }

      const idx = seg.sceneIndex ?? 0;
      const sc = scenes[idx];
      const img = images[idx];
      const useProc = Boolean(sc.pose && sc.prop);
      // the hero's face follows what the narrator is saying in this scene
      const sceneFeeling = sceneEmotions[idx];

      targetCtx.fillStyle = isDarkTheme ? '#141312' : '#F5F0E6';
      targetCtx.fillRect(0, 0, width, height);

      if (useProc) {
        targetCtx.save();
        const zoom = (1 + segProgress * 0.045) * extraScale;
        const panX = Math.sin(segProgress * Math.PI) * (idx % 2 === 0 ? 8 : -8);
        targetCtx.translate(width / 2 + panX, height / 2 + extraPanY);
        targetCtx.scale(zoom, zoom);
        targetCtx.translate(-width / 2, -height / 2);

        drawAnimatedSketchScene(
          targetCtx,
          {
            sceneId: sc.id,
            pose: sc.pose || 'standing_holding',
            prop: sc.prop || 'bowl_gold',
            category,
            density: visualDensity,
            setting: sc.setting,
            companion: sc.companion,
            mood: sc.mood,
            seedOffset: 42 + sc.id * 7,
            width,
            height,
            sceneProgress: segProgress,
            sceneIndex: idx,
            face: sceneFeeling ? getFaceParams(sceneFeeling, segProgress, globalElapsed) : undefined,
          },
          globalElapsed,
        );
        targetCtx.restore();
      } else if (img) {
        const scale = (1.02 + segProgress * 0.05) * extraScale;
        const panX = (idx % 2 === 0 ? 1 : -1) * (segProgress - 0.5) * 20;
        const panY = (segProgress - 0.5) * -12 + extraPanY;
        const drawW = width * scale;
        const drawH = height * scale;
        const offsetX = (width - drawW) / 2 + panX;
        const offsetY = (height - drawH) / 2 + panY - 36;
        targetCtx.drawImage(img, offsetX, offsetY, drawW, drawH);

        drawWatercolorGlow(
          targetCtx,
          width * 0.5,
          height * 0.6,
          165 + Math.sin(globalElapsed * 1.6) * 20,
          palette.accentSoft,
        );
        drawAmbientParticles(
          targetCtx,
          width,
          height,
          globalElapsed,
          palette.accentHex,
          false,
          20,
        );
      }
    };

    const TRANSITION_SEC = 1.05;

    const renderVideoFrameAtTime = (elapsed: number) => {
      const activeState = resolveTimelineSegmentAt(timeline, elapsed);
      if (!activeState) return;

      const {segmentIndex, segment, segmentElapsedSec, segmentProgress} = activeState;

      const isCrossDissolving =
        segmentIndex > 0 &&
        segmentElapsedSec < TRANSITION_SEC &&
        Boolean(outgoingCtx) &&
        Boolean(incomingCtx);

      if (isCrossDissolving && outgoingCtx && incomingCtx) {
        const mix = smootherstep(segmentElapsedSec / TRANSITION_SEC);
        const prevSeg = timeline.segments[segmentIndex - 1];
        renderSegmentVisual(outgoingCtx, prevSeg, 1, elapsed, 1 + mix * 0.04, -mix * 10);
        renderSegmentVisual(
          incomingCtx,
          segment,
          segmentProgress,
          elapsed,
          1.032 - mix * 0.032,
          (1 - mix) * 10,
        );

        resetCanvasState(canvasCtx);
        canvasCtx.globalAlpha = 1;
        canvasCtx.drawImage(outgoingCanvas, 0, 0, width, height);
        canvasCtx.globalAlpha = mix;
        canvasCtx.drawImage(incomingCanvas, 0, 0, width, height);
        canvasCtx.globalAlpha = 1;
      } else {
        renderSegmentVisual(canvasCtx, segment, segmentProgress, elapsed, 1, 0);
      }

      // Gentle opening fade-in and closing fade-out
      if (segmentIndex === 0 && segmentElapsedSec < 0.75) {
        const introAlpha = 1 - smootherstep(segmentElapsedSec / 0.75);
        canvasCtx.fillStyle = isDarkTheme
          ? `rgba(20, 19, 18, ${introAlpha * 0.85})`
          : `rgba(243, 239, 228, ${introAlpha * 0.85})`;
        canvasCtx.fillRect(0, 0, width, height);
      } else if (totalDuration - elapsed < 1.0) {
        const outroAlpha = 1 - smootherstep((totalDuration - elapsed) / 1.0);
        canvasCtx.fillStyle = isDarkTheme
          ? `rgba(20, 19, 18, ${outroAlpha * 0.88})`
          : `rgba(243, 239, 228, ${outroAlpha * 0.88})`;
        canvasCtx.fillRect(0, 0, width, height);
      }

      // Draw scene captions ONLY on story scene segments (intro/outro render their own full brand layout)
      if (showCaptions && segment.kind === 'scene' && segment.sceneIndex !== undefined) {
        const scene = scenes[segment.sceneIndex];
        const sceneAudioBuf =
          voiceMode === 'ai' ? sceneBuffers[segment.sceneIndex] : null;
        const speechProgress = sceneAudioBuf
          ? Math.max(
              0,
              Math.min(
                1,
                (segmentElapsedSec - 0.25) / Math.max(0.5, sceneAudioBuf.duration),
              ),
            )
          : segmentProgress;

        // Soft top readability scrim
        const topScrim = canvasCtx.createLinearGradient(0, 72, 0, 480);
        topScrim.addColorStop(0, 'rgba(0,0,0,0)');
        topScrim.addColorStop(
          0.22,
          isDarkTheme ? 'rgba(20, 19, 18, 0.72)' : 'rgba(245, 240, 230, 0.84)',
        );
        topScrim.addColorStop(
          0.75,
          isDarkTheme ? 'rgba(20, 19, 18, 0.44)' : 'rgba(245, 240, 230, 0.50)',
        );
        topScrim.addColorStop(1, 'rgba(0,0,0,0)');
        canvasCtx.fillStyle = topScrim;
        canvasCtx.fillRect(0, 72, width, 408);

        const shortChapter = videoTitle.split(':')[0].trim();
        let chapterBottomY = 160;
        if (shortChapter) {
          canvasCtx.save();
          const chapterFontPx = shortChapter.length > 28 ? 18 : 20;
          canvasCtx.font = `italic 500 ${chapterFontPx}px "Fraunces", Georgia, serif`;
          canvasCtx.textBaseline = 'top';
          canvasCtx.textAlign = 'center';
          const titleAlpha = Math.min(1, segmentElapsedSec / 0.55);
          canvasCtx.globalAlpha = titleAlpha;
          canvasCtx.fillStyle = isDarkTheme
            ? 'rgba(245, 240, 230, 0.72)'
            : '#3D3832';

          const chapterLines = wrapWordsIntoLines(
            canvasCtx,
            shortChapter,
            width - 140,
          ).slice(0, 2);
          const chapterLineH = chapterFontPx + 7;
          const chapterStartY = chapterLines.length > 1 ? 104 : 116;

          chapterLines.forEach((ln, idx) => {
            canvasCtx.fillText(
              ln.words.join(' '),
              width / 2,
              chapterStartY + idx * chapterLineH,
            );
          });

          if (chapterLines.length === 1 && chapterLines[0].width < width - 220) {
            const lineMidY = chapterStartY + chapterFontPx * 0.55;
            const textW = chapterLines[0].width;
            canvasCtx.strokeStyle = isDarkTheme
              ? 'rgba(184, 137, 58, 0.55)'
              : 'rgba(184, 137, 58, 0.45)';
            canvasCtx.lineWidth = 1.5;
            const lineGap = 14;
            const lineLen = 20;
            canvasCtx.beginPath();
            canvasCtx.moveTo(width / 2 - textW / 2 - lineGap - lineLen, lineMidY);
            canvasCtx.lineTo(width / 2 - textW / 2 - lineGap, lineMidY);
            canvasCtx.moveTo(width / 2 + textW / 2 + lineGap, lineMidY);
            canvasCtx.lineTo(width / 2 + textW / 2 + lineGap + lineLen, lineMidY);
            canvasCtx.stroke();
          }

          chapterBottomY = chapterStartY + chapterLines.length * chapterLineH;
          canvasCtx.restore();
        }

        const syncedNarrationText =
          (scene.voiceover && scene.voiceover.trim()) || scene.caption;
        const sceneWordTimeline = sceneWordTimings[segment.sceneIndex] ?? null;
        const audioElapsedSec = sceneAudioBuf
          ? Math.max(0, segmentElapsedSec - 0.25)
          : undefined;
        const headlineY = Math.max(200, chapterBottomY + 24);
        const usedH = drawSyncedGoldSubtitleBlock({
          ctx: canvasCtx,
          text: syncedNarrationText,
          centerX: width / 2,
          startY: headlineY,
          maxWidth: width - 128,
          lineHeight: 50,
          font: '700 38px "Fraunces", Georgia, serif',
          speechProgress,
          audioElapsedSec,
          audioTimeline: sceneWordTimeline,
          sceneElapsed: segmentElapsedSec,
          isDarkBg: isDarkTheme,
          maxLines: 3,
        });

        if (scene.captionSecondary?.trim()) {
          canvasCtx.save();
          canvasCtx.font = '500 22px "Plus Jakarta Sans", sans-serif';
          canvasCtx.fillStyle = isDarkTheme ? '#D6D3D1' : '#3D3832';
          canvasCtx.textAlign = 'center';
          canvasCtx.textBaseline = 'top';
          const secLines = wrapWordsIntoLines(
            canvasCtx,
            scene.captionSecondary.trim(),
            width - 144,
          ).slice(0, 2);
          secLines.forEach((ln, idx) => {
            canvasCtx.fillText(
              ln.words.join(' '),
              width / 2,
              headlineY + usedH + 8 + idx * 30,
            );
          });
          canvasCtx.restore();
        }

        canvasCtx.save();
        canvasCtx.font = '500 17px "IBM Plex Mono", monospace';
        canvasCtx.fillStyle = isDarkTheme
          ? 'rgba(245, 240, 230, 0.58)'
          : 'rgba(61, 56, 50, 0.72)';
        canvasCtx.shadowColor = isDarkTheme
          ? 'rgba(0, 0, 0, 0.5)'
          : 'rgba(245, 240, 230, 0.75)';
        canvasCtx.shadowBlur = 6;
        canvasCtx.textAlign = 'center';
        canvasCtx.textBaseline = 'middle';
        canvasCtx.fillText(brandHandle.toLowerCase(), width / 2, 1234);
        canvasCtx.restore();
      }
    };

    // PRIMARY DETERMINISTIC PATH:
    // OfflineAudioContext (exact 48kHz stereo WAV) + WebCodecs VideoEncoder (locked frame timestamps frameIdx / 30)
    // Eliminates wall-clock drift, tab-sleep duration stretching (6-minute bug), and A/V epoch mismatch forever.
    const EXPORT_FPS = 30;
    const yieldToEventLoop = (): Promise<void> =>
      new Promise((resolve) => {
        if (typeof MessageChannel !== 'undefined') {
          const ch = new MessageChannel();
          ch.port1.onmessage = () => resolve();
          ch.port2.postMessage(null);
        } else {
          setTimeout(resolve, 0);
        }
      });

    const canTryDeterministicOffline =
      typeof OfflineAudioContext !== 'undefined' &&
      typeof VideoEncoder !== 'undefined' &&
      typeof VideoFrame !== 'undefined';

    if (canTryDeterministicOffline) {
      try {
        const codecCandidates: Array<{
          container: 'mp4' | 'webm';
          webCodecsCodec: string;
          muxCodec: string;
        }> = [
          {container: 'mp4', webCodecsCodec: 'avc1.64002a', muxCodec: 'avc'},
          {container: 'mp4', webCodecsCodec: 'avc1.4d002a', muxCodec: 'avc'},
          {container: 'mp4', webCodecsCodec: 'avc1.42e02a', muxCodec: 'avc'},
          {container: 'webm', webCodecsCodec: 'vp09.00.41.08', muxCodec: 'V_VP9'},
          {container: 'webm', webCodecsCodec: 'vp8', muxCodec: 'V_VP8'},
        ];

        let chosenCodec: (typeof codecCandidates)[number] | null = null;
        for (const candidate of codecCandidates) {
          try {
            const support = await VideoEncoder.isConfigSupported({
              codec: candidate.webCodecsCodec,
              width: pixelWidth,
              height: pixelHeight,
              bitrate: 6_500_000,
              framerate: EXPORT_FPS,
              latencyMode: 'realtime',
              hardwareAcceleration: 'prefer-hardware',
            });
            if (support.supported) {
              chosenCodec = candidate;
              break;
            }
          } catch {
            // probe next codec
          }
        }

        if (chosenCodec) {
          onProgress?.(5);
          const sampleRate = 48000;
          const offlineCtx = new OfflineAudioContext(
            2,
            Math.max(sampleRate, Math.ceil(totalDuration * sampleRate)),
            sampleRate,
          );
          scheduleExportAudioGraph(offlineCtx, offlineCtx.destination, 0);
          const renderedAudio = await offlineCtx.startRendering();
          const audioWavBytes = encodeAudioBufferToWavBytes(renderedAudio);
          onProgress?.(10);

          const totalFrames = Math.max(1, Math.ceil(totalDuration * EXPORT_FPS));
          const frameDurationUs = Math.round(1_000_000 / EXPORT_FPS);

          let videoBytes: Uint8Array;
          if (chosenCodec.container === 'mp4') {
            const target = new Mp4Muxer.ArrayBufferTarget();
            const muxer = new Mp4Muxer.Muxer({
              target,
              video: {
                codec: 'avc',
                width: pixelWidth,
                height: pixelHeight,
                frameRate: EXPORT_FPS,
              },
              fastStart: 'in-memory',
              firstTimestampBehavior: 'offset',
            });

            let encodeErr: unknown = null;
            const encoder = new VideoEncoder({
              output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
              error: (err) => {
                encodeErr = err;
              },
            });
            encoder.configure({
              codec: chosenCodec.webCodecsCodec,
              width: pixelWidth,
              height: pixelHeight,
              bitrate: 6_500_000,
              framerate: EXPORT_FPS,
              latencyMode: 'realtime',
              hardwareAcceleration: 'prefer-hardware',
            });

            for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
              if (encodeErr) throw encodeErr;
              while (encoder.encodeQueueSize > 12) {
                await new Promise((r) => setTimeout(r, 4));
              }
              const elapsed = frameIdx / EXPORT_FPS;
              renderVideoFrameAtTime(elapsed);

              const timestampUs = Math.round((frameIdx * 1_000_000) / EXPORT_FPS);
              const frame = new VideoFrame(canvas, {
                timestamp: timestampUs,
                duration: frameDurationUs,
              });
              encoder.encode(frame, {keyFrame: frameIdx % EXPORT_FPS === 0});
              frame.close();

              if (frameIdx % 12 === 0) {
                onProgress?.(10 + Math.round((frameIdx / totalFrames) * 78));
                await yieldToEventLoop();
              }
            }

            await encoder.flush();
            encoder.close();
            if (encodeErr) throw encodeErr;
            muxer.finalize();
            videoBytes = new Uint8Array(target.buffer);
          } else {
            const target = new WebmMuxer.ArrayBufferTarget();
            const muxer = new WebmMuxer.Muxer({
              target,
              video: {
                codec: chosenCodec.muxCodec,
                width: pixelWidth,
                height: pixelHeight,
                frameRate: EXPORT_FPS,
              },
              firstTimestampBehavior: 'offset',
            });

            let encodeErr: unknown = null;
            const encoder = new VideoEncoder({
              output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
              error: (err) => {
                encodeErr = err;
              },
            });
            encoder.configure({
              codec: chosenCodec.webCodecsCodec,
              width: pixelWidth,
              height: pixelHeight,
              bitrate: 6_500_000,
              framerate: EXPORT_FPS,
              latencyMode: 'realtime',
              hardwareAcceleration: 'prefer-hardware',
            });

            for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
              if (encodeErr) throw encodeErr;
              while (encoder.encodeQueueSize > 12) {
                await new Promise((r) => setTimeout(r, 4));
              }
              const elapsed = frameIdx / EXPORT_FPS;
              renderVideoFrameAtTime(elapsed);

              const timestampUs = Math.round((frameIdx * 1_000_000) / EXPORT_FPS);
              const frame = new VideoFrame(canvas, {
                timestamp: timestampUs,
                duration: frameDurationUs,
              });
              encoder.encode(frame, {keyFrame: frameIdx % EXPORT_FPS === 0});
              frame.close();

              if (frameIdx % 12 === 0) {
                onProgress?.(10 + Math.round((frameIdx / totalFrames) * 78));
                await yieldToEventLoop();
              }
            }

            await encoder.flush();
            encoder.close();
            if (encodeErr) throw encodeErr;
            muxer.finalize();
            videoBytes = new Uint8Array(target.buffer);
          }

          onProgress?.(92);
          const avBundle = packDeterministicAvBundle({
            videoExt: chosenCodec.container,
            videoBytes,
            audioBytes: audioWavBytes,
            durationSec: totalDuration,
          });
          const mp4Blob = await transcodeVideoBlobToMp4(avBundle, totalDuration);
          onProgress?.(100);
          return mp4Blob;
        }
      } catch (offlineErr) {
        console.warn(
          'Deterministic WebCodecs export unavailable, falling back to clamped MediaRecorder:',
          offlineErr,
        );
      }
    }

    // FALLBACK PATH (older browsers without VideoEncoder): MediaRecorder with strict FFmpeg duration clamping
    if (decodeCtx.state === 'suspended') {
      await decodeCtx.resume();
    }
    const dest = decodeCtx.createMediaStreamDestination();
    const startTime = decodeCtx.currentTime + 0.12;
    scheduleExportAudioGraph(decodeCtx, dest, startTime);

    const videoStream = canvas.captureStream(EXPORT_FPS);
    const combinedStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ]);

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';

    const recorder = new MediaRecorder(combinedStream, {
      mimeType,
      videoBitsPerSecond: 8_500_000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    const rawWebmBlob = await new Promise<Blob>((resolve, reject) => {
      let rafId = 0;

      recorder.onerror = () => {
        window.cancelAnimationFrame(rafId);
        reject(new Error('Video kaydı sırasında bir hata oluştu.'));
      };

      recorder.onstop = () => {
        window.cancelAnimationFrame(rafId);
        resolve(new Blob(chunks, {type: 'video/webm'}));
      };

      recorder.start(250);

      const renderFrame = () => {
        const elapsed = Math.max(0, decodeCtx.currentTime - startTime);
        onProgress?.(Math.min(85, Math.round((elapsed / totalDuration) * 85)));

        if (elapsed >= totalDuration) {
          onProgress?.(88);
          recorder.stop();
          return;
        }

        renderVideoFrameAtTime(elapsed);
        rafId = window.requestAnimationFrame(renderFrame);
      };

      rafId = window.requestAnimationFrame(renderFrame);
    });

    onProgress?.(92);
    const mp4Blob = await transcodeVideoBlobToMp4(rawWebmBlob, totalDuration);
    onProgress?.(100);
    return mp4Blob;
  } finally {
    await decodeCtx.close().catch(() => {});
  }
}

export const exportVerticalWebmVideo = exportVerticalMp4Video;
