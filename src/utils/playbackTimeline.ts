/**
 * Pure timeline & audio swell envelope calculations for Zamansız'ı videos.
 * Shared between Live Preview playback (App.tsx) and WebM Video Export (videoExporter.ts)
 * so intro timing, scene durations, and outro music swell stay 100% synchronized.
 */

export type TimelineSegmentKind = 'intro' | 'scene' | 'outro';

export interface TimelineSceneDurationInput {
  id: number;
  durationSec: number;
}

export interface TimelineSegment {
  key: string;
  kind: TimelineSegmentKind;
  sceneIndex?: number;
  sceneId?: number;
  startSec: number;
  durationSec: number;
  endSec: number;
  narratorSilent: boolean;
}

export interface VideoTimeline {
  segments: TimelineSegment[];
  totalDurationSec: number;
  introEndSec: number;
  narrationEndSec: number;
  outroStartSec: number | null;
  outroDurationSec: number;
}

export interface BuildTimelineOptions {
  scenes: TimelineSceneDurationInput[];
  includeIntroOutro: boolean;
  introDurationSec?: number;
  outroDurationSec?: number;
}

export const DEFAULT_INTRO_DURATION_SEC = 2.8;
export const DEFAULT_OUTRO_DURATION_SEC = 8.5;
export const OUTRO_SWELL_RAMP_SEC = 1.6;
export const OUTRO_FADE_OUT_SEC = 1.8;
export const INTRO_FADE_IN_SEC = 1.8;

export function buildVideoTimeline(options: BuildTimelineOptions): VideoTimeline {
  const {
    scenes,
    includeIntroOutro,
    introDurationSec = DEFAULT_INTRO_DURATION_SEC,
    outroDurationSec = DEFAULT_OUTRO_DURATION_SEC,
  } = options;

  const segments: TimelineSegment[] = [];
  let cursor = 0;

  if (includeIntroOutro && introDurationSec > 0) {
    const dur = Math.max(1.2, introDurationSec);
    segments.push({
      key: 'intro',
      kind: 'intro',
      startSec: cursor,
      durationSec: dur,
      endSec: cursor + dur,
      narratorSilent: true,
    });
    cursor += dur;
  }

  const introEndSec = cursor;

  scenes.forEach((scene, index) => {
    const dur = Math.max(1.5, scene.durationSec);
    segments.push({
      key: `scene-${scene.id}`,
      kind: 'scene',
      sceneIndex: index,
      sceneId: scene.id,
      startSec: cursor,
      durationSec: dur,
      endSec: cursor + dur,
      narratorSilent: false,
    });
    cursor += dur;
  });

  const narrationEndSec = cursor;
  let outroStartSec: number | null = null;
  let actualOutroDur = 0;

  if (includeIntroOutro && outroDurationSec > 0) {
    const dur = Math.max(2.5, outroDurationSec);
    outroStartSec = cursor;
    actualOutroDur = dur;
    segments.push({
      key: 'outro',
      kind: 'outro',
      startSec: cursor,
      durationSec: dur,
      endSec: cursor + dur,
      narratorSilent: true,
    });
    cursor += dur;
  }

  return {
    segments,
    totalDurationSec: cursor,
    introEndSec,
    narrationEndSec,
    outroStartSec,
    outroDurationSec: actualOutroDur,
  };
}

export interface ActiveTimelineState {
  segmentIndex: number;
  segment: TimelineSegment;
  segmentElapsedSec: number;
  segmentProgress: number;
}

export function resolveTimelineSegmentAt(
  timeline: VideoTimeline,
  elapsedSec: number,
): ActiveTimelineState | null {
  if (timeline.segments.length === 0) return null;

  const clamped = Math.max(0, Math.min(timeline.totalDurationSec, elapsedSec));

  for (let i = 0; i < timeline.segments.length; i++) {
    const seg = timeline.segments[i];
    if (clamped < seg.endSec || i === timeline.segments.length - 1) {
      const segElapsed = Math.max(0, clamped - seg.startSec);
      const segProgress = Math.max(0, Math.min(1, segElapsed / seg.durationSec));
      return {
        segmentIndex: i,
        segment: seg,
        segmentElapsedSec: segElapsed,
        segmentProgress: segProgress,
      };
    }
  }

  return null;
}

/**
 * Computes the emotionally resonant swelled background music volume for the silent outro.
 * Gently raises quiet ducked narration beds so viewers feel the depth of the music and message,
 * while clamping safely below clipping.
 */
export function computeOutroSwellVolume(baseMusicVolume: number): number {
  const safeBase = Math.max(0, Math.min(1, baseMusicVolume));
  if (safeBase <= 0.001) return 0;
  const boosted = Math.max(safeBase * 1.95, safeBase + 0.2);
  return Number(Math.min(0.82, boosted).toFixed(4));
}

export interface MusicGainPoint {
  timeOffsetSec: number;
  gain: number;
}

/**
 * Generates deterministic Web Audio gain automation keyframes for the entire video timeline:
 * - Soft, gradual opening fade-in on intro so background music never starts loud
 * - Steady narration-ducked level continuously across all 5 story scenes (including Scene 05)
 * - Expressive crescendo swell when the narrator stops and the outro holds
 * - Gentle fade-out to silence at the very end
 */
export function computeMusicEnvelopePoints(options: {
  timeline: VideoTimeline;
  baseMusicVolume: number;
  musicEnabled: boolean;
  dramaticFinalDrop?: boolean;
  hushStartRatio?: number;
}): MusicGainPoint[] {
  const {timeline, baseMusicVolume, musicEnabled} = options;
  const total = timeline.totalDurationSec;
  if (!musicEnabled || baseMusicVolume <= 0.001 || total <= 0) {
    return [{timeOffsetSec: 0, gain: 0}];
  }

  const base = Math.max(0, Math.min(1, baseMusicVolume));
  const points: MusicGainPoint[] = [];

  let baseReachedAt = 0;
  if (timeline.introEndSec > 0) {
    const introGentleTarget = Number((base * 0.72).toFixed(4));
    const introMidFade = Math.min(INTRO_FADE_IN_SEC, timeline.introEndSec * 0.72);
    points.push({timeOffsetSec: 0, gain: 0.001});
    points.push({timeOffsetSec: introMidFade, gain: introGentleTarget});
    points.push({timeOffsetSec: timeline.introEndSec, gain: base});
    baseReachedAt = timeline.introEndSec;
  } else {
    const fadeInSec = Math.min(INTRO_FADE_IN_SEC, total * 0.2);
    points.push({timeOffsetSec: 0, gain: 0.001});
    points.push({timeOffsetSec: fadeInSec, gain: base});
    baseReachedAt = fadeInSec;
  }

  if (timeline.outroStartSec !== null && timeline.outroDurationSec > 0) {
    const outroStart = timeline.outroStartSec;
    const outroDur = timeline.outroDurationSec;
    const swellGain = computeOutroSwellVolume(base);
    const rampUpSec = Math.min(OUTRO_SWELL_RAMP_SEC, outroDur * 0.38);
    const fadeOutSec = Math.min(OUTRO_FADE_OUT_SEC, outroDur * 0.35);
    const swellPeakStart = outroStart + rampUpSec;
    const fadeOutStart = Math.max(swellPeakStart + 0.2, total - fadeOutSec);

    if (outroStart > baseReachedAt) {
      points.push({timeOffsetSec: outroStart, gain: base});
    }

    points.push({timeOffsetSec: swellPeakStart, gain: swellGain});
    if (fadeOutStart > swellPeakStart) {
      points.push({timeOffsetSec: fadeOutStart, gain: swellGain});
    }
    points.push({timeOffsetSec: total, gain: 0.001});
  } else {
    const fadeOutSec = Math.min(1.0, total * 0.15);
    const fadeOutStart = Math.max(baseReachedAt, total - fadeOutSec);
    if (fadeOutStart > baseReachedAt) {
      points.push({timeOffsetSec: fadeOutStart, gain: base});
    }
    points.push({timeOffsetSec: total, gain: 0.001});
  }

  return points;
}

/**
 * Evaluates the piecewise-linear music volume at any elapsed timestamp (for live UI & tests).
 */
export function evaluateMusicEnvelopeAt(
  points: MusicGainPoint[],
  elapsedSec: number,
): number {
  if (points.length === 0) return 0;
  if (elapsedSec <= points[0].timeOffsetSec) return points[0].gain;
  const last = points[points.length - 1];
  if (elapsedSec >= last.timeOffsetSec) return last.gain;

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (elapsedSec >= a.timeOffsetSec && elapsedSec <= b.timeOffsetSec) {
      const span = b.timeOffsetSec - a.timeOffsetSec;
      if (span <= 0) return b.gain;
      const t = (elapsedSec - a.timeOffsetSec) / span;
      return a.gain + (b.gain - a.gain) * t;
    }
  }
  return last.gain;
}

export interface PlayStartDecision {
  nextPhase: TimelineSegmentKind;
  nextSceneIndex: number;
  shouldResetCompletedFlag: boolean;
}

/**
 * Determines which timeline segment should start when the user presses Play.
 * - If the user manually selected Outro (or any scene), play immediately from that segment.
 * - Only rewind to Intro (or Scene 0) if the previous playback run finished naturally at the end.
 */
export function resolvePlayStartState(params: {
  previewPhase: TimelineSegmentKind;
  activeSceneIndex: number;
  sceneCount: number;
  includeIntroOutro: boolean;
  hasPlaybackCompleted: boolean;
}): PlayStartDecision {
  const {
    previewPhase,
    activeSceneIndex,
    sceneCount,
    includeIntroOutro,
    hasPlaybackCompleted,
  } = params;

  if (hasPlaybackCompleted) {
    if (includeIntroOutro) {
      return {
        nextPhase: 'intro',
        nextSceneIndex: 0,
        shouldResetCompletedFlag: true,
      };
    }
    return {
      nextPhase: 'scene',
      nextSceneIndex: 0,
      shouldResetCompletedFlag: true,
    };
  }

  if (!includeIntroOutro && previewPhase !== 'scene') {
    return {
      nextPhase: 'scene',
      nextSceneIndex: Math.max(0, Math.min(sceneCount - 1, activeSceneIndex)),
      shouldResetCompletedFlag: false,
    };
  }

  return {
    nextPhase: previewPhase,
    nextSceneIndex: Math.max(0, Math.min(sceneCount - 1, activeSceneIndex)),
    shouldResetCompletedFlag: false,
  };
}

