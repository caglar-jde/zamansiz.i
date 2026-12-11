import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVideoTimeline,
  computeMusicEnvelopePoints,
  computeOutroSwellVolume,
  evaluateMusicEnvelopeAt,
  resolveTimelineSegmentAt,
} from './playbackTimeline';

const FIVE_SCENES = [
  {id: 1, durationSec: 6},
  {id: 2, durationSec: 7},
  {id: 3, durationSec: 8},
  {id: 4, durationSec: 9},
  {id: 5, durationSec: 8},
];

test('buildVideoTimeline creates intro, 5 scenes, and outro with silent brand bookends', () => {
  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: true,
    introDurationSec: 2.8,
    outroDurationSec: 5.5,
  });

  assert.equal(tl.segments.length, 7);
  assert.equal(tl.segments[0].kind, 'intro');
  assert.equal(tl.segments[0].narratorSilent, true);
  assert.equal(tl.segments[0].startSec, 0);
  assert.equal(tl.segments[0].endSec, 2.8);

  assert.equal(tl.segments[1].kind, 'scene');
  assert.equal(tl.segments[1].sceneIndex, 0);
  assert.equal(tl.segments[1].narratorSilent, false);
  assert.equal(tl.segments[1].startSec, 2.8);

  const outro = tl.segments[6];
  assert.equal(outro.kind, 'outro');
  assert.equal(outro.narratorSilent, true);
  assert.equal(outro.durationSec, 5.5);
  assert.ok(Math.abs(tl.narrationEndSec - 40.8) < 1e-6);
  assert.ok(Math.abs(tl.totalDurationSec - 46.3) < 1e-6);
});

test('buildVideoTimeline omits intro and outro when disabled', () => {
  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: false,
  });

  assert.equal(tl.segments.length, 5);
  assert.equal(tl.segments[0].kind, 'scene');
  assert.equal(tl.outroStartSec, null);
  assert.equal(tl.totalDurationSec, 38);
});

test('resolveTimelineSegmentAt maps elapsed timestamps accurately across intro, scenes, and outro', () => {
  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: true,
    introDurationSec: 3,
    outroDurationSec: 6,
  });

  const atIntro = resolveTimelineSegmentAt(tl, 1.5);
  assert.equal(atIntro?.segment.kind, 'intro');
  assert.ok(Math.abs((atIntro?.segmentProgress ?? 0) - 0.5) < 1e-6);

  const atScene2 = resolveTimelineSegmentAt(tl, 10);
  assert.equal(atScene2?.segment.kind, 'scene');
  assert.equal(atScene2?.segment.sceneId, 2);

  const atOutro = resolveTimelineSegmentAt(tl, 44);
  assert.equal(atOutro?.segment.kind, 'outro');
  assert.equal(atOutro?.segment.narratorSilent, true);
});

test('computeOutroSwellVolume boosts quiet narration beds and clamps high beds safely', () => {
  assert.equal(computeOutroSwellVolume(0), 0);
  const quietBoost = computeOutroSwellVolume(0.2);
  assert.ok(quietBoost >= 0.39 && quietBoost <= 0.45, `Expected ~0.40, got ${quietBoost}`);

  const mediumBoost = computeOutroSwellVolume(0.35);
  assert.ok(mediumBoost > 0.6, `Expected >0.6, got ${mediumBoost}`);

  const clampedBoost = computeOutroSwellVolume(0.75);
  assert.equal(clampedBoost, 0.82);
});

test('music envelope stays ducked during narration, swells during outro, and fades cleanly at end', () => {
  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: true,
    introDurationSec: 2.8,
    outroDurationSec: 5.5,
  });

  const points = computeMusicEnvelopePoints({
    timeline: tl,
    baseMusicVolume: 0.2,
    musicEnabled: true,
  });

  const duringNarration = evaluateMusicEnvelopeAt(points, 15);
  const atOutroStart = evaluateMusicEnvelopeAt(points, tl.outroStartSec!);
  const duringOutroPeak = evaluateMusicEnvelopeAt(points, tl.outroStartSec! + 2.5);
  const atVeryEnd = evaluateMusicEnvelopeAt(points, tl.totalDurationSec);

  assert.ok(Math.abs(duringNarration - 0.2) < 1e-4);
  assert.ok(Math.abs(atOutroStart - 0.2) < 1e-4);
  assert.ok(
    duringOutroPeak > duringNarration * 1.8,
    `Outro peak ${duringOutroPeak} should swell significantly above narration ${duringNarration}`,
  );
  assert.ok(atVeryEnd <= 0.002, `End volume ${atVeryEnd} should fade to near silence`);
});

test('music envelope returns 0 when musicEnabled is false', () => {
  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: true,
  });
  const points = computeMusicEnvelopePoints({
    timeline: tl,
    baseMusicVolume: 0.3,
    musicEnabled: false,
  });
  assert.equal(evaluateMusicEnvelopeAt(points, 10), 0);
  assert.equal(evaluateMusicEnvelopeAt(points, tl.totalDurationSec - 2), 0);
});

test('deriveCarouselReflectionQuestion returns non-empty contextual question in TR and EN', async () => {
  const {deriveCarouselReflectionQuestion} = await import('./carouselRenderer');
  const kintsugiTr = deriveCarouselReflectionQuestion({
    videoTitle: 'Kintsugi: Kırılan Yerlerinden Altınla Birleşmek',
    category: 'hayat_dersi',
    languageMode: 'tr',
  });
  assert.ok(kintsugiTr.includes('?'));
  assert.ok(kintsugiTr.toLowerCase().includes('yara'));

  const tiredTr = deriveCarouselReflectionQuestion({
    videoTitle: 'Yorgun Hissettiğinde Zihnini Dinlendirmenin Yolu',
    category: 'psikoloji',
    languageMode: 'tr',
  });
  assert.ok(tiredTr.includes('?'));
  assert.ok(tiredTr.toLowerCase().includes('zihnini'));

  const enQuestion = deriveCarouselReflectionQuestion({
    videoTitle: 'Stoic Calm',
    category: 'filozof',
    languageMode: 'en',
  });
  assert.ok(enQuestion.includes('?'));
});

test('resolvePlayStartState plays manually selected Outro without rewinding to Intro', async () => {
  const {resolvePlayStartState} = await import('./playbackTimeline');

  // User clicked Outro in timeline -> presses Play: must stay on Outro!
  const manualOutro = resolvePlayStartState({
    previewPhase: 'outro',
    activeSceneIndex: 4,
    sceneCount: 5,
    includeIntroOutro: true,
    hasPlaybackCompleted: false,
  });
  assert.equal(manualOutro.nextPhase, 'outro');
  assert.equal(manualOutro.shouldResetCompletedFlag, false);

  // Playback completed naturally at end of Outro -> presses Play again: rewinds to Intro!
  const replayAfterComplete = resolvePlayStartState({
    previewPhase: 'outro',
    activeSceneIndex: 4,
    sceneCount: 5,
    includeIntroOutro: true,
    hasPlaybackCompleted: true,
  });
  assert.equal(replayAfterComplete.nextPhase, 'intro');
  assert.equal(replayAfterComplete.nextSceneIndex, 0);
  assert.equal(replayAfterComplete.shouldResetCompletedFlag, true);

  // Without intro/outro, manually clicking last scene plays last scene instead of rewinding
  const manualLastScene = resolvePlayStartState({
    previewPhase: 'scene',
    activeSceneIndex: 4,
    sceneCount: 5,
    includeIntroOutro: false,
    hasPlaybackCompleted: false,
  });
  assert.equal(manualLastScene.nextPhase, 'scene');
  assert.equal(manualLastScene.nextSceneIndex, 4);
});

test('extended 8.5s default outro sustains full swelled volume before gentle fade-out', async () => {
  const {DEFAULT_OUTRO_DURATION_SEC} = await import('./playbackTimeline');
  assert.equal(DEFAULT_OUTRO_DURATION_SEC, 8.5);

  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: true,
  });
  const outro = tl.segments[tl.segments.length - 1];
  assert.equal(outro.kind, 'outro');
  assert.equal(outro.durationSec, 8.5);

  const points = computeMusicEnvelopePoints({
    timeline: tl,
    baseMusicVolume: 0.2,
    musicEnabled: true,
  });
  const swellEarly = evaluateMusicEnvelopeAt(points, tl.outroStartSec! + 2.0);
  const swellMid = evaluateMusicEnvelopeAt(points, tl.outroStartSec! + 6.0);
  const endVol = evaluateMusicEnvelopeAt(points, tl.totalDurationSec);

  assert.ok(swellEarly >= 0.39, `Expected swelled volume at +2s, got ${swellEarly}`);
  assert.ok(swellMid >= 0.39, `Expected sustained swelled volume at +6s, got ${swellMid}`);
  assert.ok(endVol <= 0.002, `Expected clean fade-out at end, got ${endVol}`);
});

test('background music stays steady across Scene 05 without dipping before Outro swell', () => {
  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: true,
    introDurationSec: 2.8,
    outroDurationSec: 8.5,
  });

  const points = computeMusicEnvelopePoints({
    timeline: tl,
    baseMusicVolume: 0.2,
    musicEnabled: true,
    dramaticFinalDrop: true,
  });

  const midStoryVol = evaluateMusicEnvelopeAt(points, 12);
  const finalSceneMid = tl.outroStartSec! - 2.0;
  const finalSceneVol = evaluateMusicEnvelopeAt(points, finalSceneMid);
  const outroPeakVol = evaluateMusicEnvelopeAt(points, tl.outroStartSec! + 2.0);

  assert.ok(Math.abs(midStoryVol - 0.2) < 1e-4);
  assert.ok(
    Math.abs(finalSceneVol - 0.2) < 1e-4,
    `Scene 05 music should continue steadily at 0.2 without ducking, got ${finalSceneVol}`,
  );
  assert.ok(
    outroPeakVol > midStoryVol * 1.8,
    `Outro peak ${outroPeakVol} should still swell cleanly above narration ${midStoryVol}`,
  );
});

test('opening intro bed fades in softly below base volume and Scene 05 keeps background music steady throughout', () => {
  const tl = buildVideoTimeline({
    scenes: FIVE_SCENES,
    includeIntroOutro: true,
    introDurationSec: 2.8,
    outroDurationSec: 8.5,
  });

  const points = computeMusicEnvelopePoints({
    timeline: tl,
    baseMusicVolume: 0.13,
    musicEnabled: true,
    dramaticFinalDrop: true,
  });

  const earlyIntroVol = evaluateMusicEnvelopeAt(points, 0.5);
  assert.ok(
    earlyIntroVol < 0.13 * 0.35,
    `Expected gentle opening fade at 0.5s, got ${earlyIntroVol}`,
  );

  const scene5 = tl.segments.find((s) => s.kind === 'scene' && s.sceneIndex === 4)!;
  const scene5LeadVol = evaluateMusicEnvelopeAt(points, scene5.startSec + 1.5);
  const scene5TailVol = evaluateMusicEnvelopeAt(points, scene5.endSec - 0.8);

  assert.ok(
    Math.abs(scene5LeadVol - 0.13) < 1e-4,
    `Expected Scene 05 lead music steady at 0.13, got ${scene5LeadVol}`,
  );
  assert.ok(
    Math.abs(scene5TailVol - 0.13) < 1e-4,
    `Expected Scene 05 tail music to stay steady at 0.13 without dipping, got ${scene5TailVol}`,
  );
});




