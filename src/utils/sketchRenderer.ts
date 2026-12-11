/**
 * Procedural Dynamic Scene & Animated Frame Renderer
 * Faithful, delicate fountain-pen sketchbook ink + watercolor aesthetics for Zamansız'ı (@zamansiz.i).
 * Scenes adapt dynamically to each script's topic, setting, symbolic prop, companion presence, and mood.
 */

import type {SceneMood, SceneSetting} from './sceneVisuals';
import type {FaceParams} from './characterEmotion';

/**
 * Feeling of the hero for the frame being drawn (set by drawAnimatedSketchScene).
 * null = the original calm face.
 */
let activeFace: FaceParams | null = null;

export type ThemeCategory = 'hayat_dersi' | 'filozof' | 'psikoloji' | 'iliskiler';
export type VisualDensity =
  | 'dynamic'
  | 'single'
  | 'lino_woodcut'
  | 'cinematic_horizon';

export interface ThemePalette {
  id: ThemeCategory;
  label: string;
  accentHex: string;
  accentSoft: string;
  accentName: string;
}

export const THEME_PALETTES: Record<ThemeCategory, ThemePalette> = {
  hayat_dersi: {
    id: 'hayat_dersi',
    label: 'Hayat Dersleri',
    accentHex: '#B8893A',
    accentSoft: 'rgba(184, 137, 58, 0.34)',
    accentName: 'Mat Eskitilmiş Altın',
  },
  filozof: {
    id: 'filozof',
    label: 'Filozof Hikâyeleri',
    accentHex: '#2C6B8E',
    accentSoft: 'rgba(44, 107, 142, 0.32)',
    accentName: 'Petrol Mavisi',
  },
  psikoloji: {
    id: 'psikoloji',
    label: 'Psikoloji & Deneyler',
    accentHex: '#5B8A6F',
    accentSoft: 'rgba(91, 138, 111, 0.32)',
    accentName: 'Adaçayı Yeşili',
  },
  iliskiler: {
    id: 'iliskiler',
    label: 'İlişkiler & Duygular',
    accentHex: '#B66678',
    accentSoft: 'rgba(182, 102, 120, 0.32)',
    accentName: 'Gül Kurusu',
  },
};

export function isDarkVisualDensity(_density?: VisualDensity | string): boolean {
  return false;
}

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothEase(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(212, 148, 58, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Renders a tapered calligraphic sumi-ink / dry-brush curve with organic pressure swell
 * and fine dry-bristle secondary fibers.
 */
function drawBrushCurve(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  strokeRgb = '24, 24, 27',
  baseWidth = 2.6,
  seedPhase = 0,
) {
  const steps = 14;
  const leftPts: Array<[number, number]> = [];
  const rightPts: Array<[number, number]> = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const px = mt * mt * x1 + 2 * mt * t * cx + t * t * x2;
    const py = mt * mt * y1 + 2 * mt * t * cy + t * t * y2;

    const tx = 2 * mt * (cx - x1) + 2 * t * (x2 - cx);
    const ty = 2 * mt * (cy - y1) + 2 * t * (y2 - cy);
    const len = Math.hypot(tx, ty) || 1;
    const nx = -ty / len;
    const ny = tx / len;

    // Organic brush pressure: fuller near start/mid, slightly tapered toward ends
    const pressure =
      0.52 +
      0.56 * Math.sin(t * Math.PI) +
      0.16 * Math.sin(t * 11 + seedPhase) +
      (t < 0.2 ? 0.14 : 0);
    const hw = Math.max(0.45, (baseWidth * pressure) / 2);

    leftPts.push([px + nx * hw, py + ny * hw]);
    rightPts.push([px - nx * hw, py - ny * hw]);
  }

  ctx.save();
  // Primary wet-ink tapered brush body
  ctx.fillStyle = `rgba(${strokeRgb}, 0.93)`;
  ctx.beginPath();
  ctx.moveTo(leftPts[0][0], leftPts[0][1]);
  for (let i = 1; i <= steps; i++) {
    ctx.lineTo(leftPts[i][0], leftPts[i][1]);
  }
  for (let i = steps; i >= 0; i--) {
    ctx.lineTo(rightPts[i][0], rightPts[i][1]);
  }
  ctx.closePath();
  ctx.fill();

  // Dry-brush bristle texture wisps along edges
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgba(${strokeRgb}, 0.34)`;
  ctx.lineWidth = Math.max(0.75, baseWidth * 0.36);
  ctx.beginPath();
  ctx.moveTo(x1 + 0.9, y1 - 0.6);
  ctx.quadraticCurveTo(cx + 1.3, cy + 0.9, x2 + 0.6, y2 + 0.4);
  ctx.stroke();

  ctx.strokeStyle = `rgba(${strokeRgb}, 0.22)`;
  ctx.lineWidth = Math.max(0.6, baseWidth * 0.25);
  ctx.beginPath();
  ctx.moveTo(x1 - 0.8, y1 + 0.7);
  ctx.quadraticCurveTo(cx - 1.1, cy - 0.8, x2 - 0.5, y2 - 0.3);
  ctx.stroke();
  ctx.restore();
}

function sketchLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rand: () => number,
  doubleStroke = true,
  strokeRgb = '24, 24, 27',
  lineWidth = 2.1,
) {
  const mx = (x1 + x2) / 2 + (rand() - 0.5) * 1.4;
  const my = (y1 + y2) / 2 + (rand() - 0.5) * 1.4;
  drawBrushCurve(ctx, x1, y1, mx, my, x2, y2, strokeRgb, lineWidth, rand() * 6);
  if (doubleStroke) {
    ctx.save();
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.28)`;
    ctx.lineWidth = lineWidth * 0.45;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1 + (rand() - 0.5) * 1.2, y1 + (rand() - 0.5) * 1.2);
    ctx.quadraticCurveTo(
      mx + (rand() - 0.5) * 1.8,
      my + (rand() - 0.5) * 1.8,
      x2 + (rand() - 0.5) * 1.2,
      y2 + (rand() - 0.5) * 1.2,
    );
    ctx.stroke();
    ctx.restore();
  }
}

function sketchCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rand: () => number,
  strokeRgb = '24, 24, 27',
  lineWidth = 2.1,
) {
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    ctx.strokeStyle =
      pass === 0 ? `rgba(${strokeRgb}, 0.92)` : `rgba(${strokeRgb}, 0.32)`;
    ctx.lineWidth = pass === 0 ? lineWidth : lineWidth * 0.55;
    ctx.beginPath();
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble = (rand() - 0.5) * (pass === 0 ? 1.1 : 1.9);
      const px = cx + Math.cos(a) * (r + wobble);
      const py = cy + Math.sin(a) * (r + wobble);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Brushed sumi-ink limb with organic pressure taper & bristle echoes.
 */
function drawInkLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bendOffset: number,
  strokeRgb = '24, 24, 27',
  lineWidth = 2.3,
) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (x1 + x2) / 2 + nx * bendOffset;
  const cy = (y1 + y2) / 2 + ny * bendOffset;

  drawBrushCurve(
    ctx,
    x1,
    y1,
    cx,
    cy,
    x2,
    y2,
    strokeRgb,
    lineWidth * 1.18,
    (x1 + y1) * 0.05,
  );
}

/**
 * Brushed teardrop shoe silhouette with tapered ink contour.
 */
function drawInkFoot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  tiltRad: number,
  strokeRgb = '24, 24, 27',
  fillBg = '#F4EDE0',
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tiltRad);
  ctx.fillStyle = fillBg;
  ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.ellipse(dir * 6.5, 0, 8.8, 3.3, dir * -0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dry-brush sole accent
  ctx.strokeStyle = `rgba(${strokeRgb}, 0.45)`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(dir * 1, 2.5);
  ctx.lineTo(dir * 12.5, 1.5);
  ctx.stroke();
  ctx.restore();
}

function drawGroundSketchTicks(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  widthSpan: number,
  strokeRgb = '24, 24, 27',
) {
  ctx.save();
  // Soft watercolor ground wash
  const shadowGrad = ctx.createRadialGradient(cx, groundY + 2, 4, cx, groundY + 2, widthSpan * 0.56);
  shadowGrad.addColorStop(0, `rgba(${strokeRgb}, 0.16)`);
  shadowGrad.addColorStop(1, `rgba(${strokeRgb}, 0)`);
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 2, widthSpan * 0.56, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Calligraphic dry-brush ground sweeps
  drawBrushCurve(
    ctx,
    cx - widthSpan * 0.46,
    groundY + 3,
    cx,
    groundY + 2,
    cx + widthSpan * 0.44,
    groundY + 4,
    strokeRgb,
    1.5,
    1.2,
  );
  ctx.strokeStyle = `rgba(${strokeRgb}, 0.28)`;
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - widthSpan * 0.3, groundY + 7);
  ctx.lineTo(cx + widthSpan * 0.18, groundY + 6.5);
  ctx.stroke();
  ctx.restore();
}

/**
 * Delicate tapered tunic drawn with layered calligraphic ink-brush edges and soft ink wash.
 */
function drawSketchbookTunic(
  ctx: CanvasRenderingContext2D,
  neckX: number,
  neckY: number,
  hemX: number,
  hemY: number,
  shoulderHalfW: number,
  hemHalfW: number,
  strokeRgb: string,
  fillBg: string,
  darkTunicShadow = false,
) {
  ctx.save();
  const midX = (neckX + hemX) / 2;
  const midY = (neckY + hemY) / 2;

  const lTopX = neckX - shoulderHalfW;
  const rTopX = neckX + shoulderHalfW;
  const lBotX = hemX - hemHalfW;
  const rBotX = hemX + hemHalfW;

  ctx.beginPath();
  ctx.moveTo(lTopX, neckY);
  ctx.quadraticCurveTo(neckX, neckY - 2, rTopX, neckY);
  ctx.quadraticCurveTo(midX + hemHalfW * 0.84, midY - 4, rBotX, hemY);
  ctx.quadraticCurveTo(hemX, hemY + 3, lBotX, hemY);
  ctx.quadraticCurveTo(midX - hemHalfW * 0.84, midY - 4, lTopX, neckY);
  ctx.closePath();

  ctx.fillStyle = fillBg;
  ctx.fill();

  const shadeGrad = ctx.createLinearGradient(lBotX, neckY, rBotX, hemY);
  if (darkTunicShadow) {
    shadeGrad.addColorStop(0, `rgba(${strokeRgb}, 0.05)`);
    shadeGrad.addColorStop(1, `rgba(${strokeRgb}, 0.22)`);
  } else {
    shadeGrad.addColorStop(0, `rgba(${strokeRgb}, 0.02)`);
    shadeGrad.addColorStop(1, `rgba(${strokeRgb}, 0.13)`);
  }
  ctx.fillStyle = shadeGrad;
  ctx.fill();
  ctx.restore();

  // Calligraphic brush strokes tracing the tunic sides & hem
  drawBrushCurve(ctx, lTopX, neckY, midX - hemHalfW * 0.84, midY - 4, lBotX, hemY, strokeRgb, 2.5, 0.4);
  drawBrushCurve(ctx, rTopX, neckY, midX + hemHalfW * 0.84, midY - 4, rBotX, hemY, strokeRgb, 2.7, 1.9);
  drawBrushCurve(ctx, lBotX, hemY, hemX, hemY + 3, rBotX, hemY, strokeRgb, 2.4, 3.1);
  drawBrushCurve(ctx, lTopX, neckY, neckX, neckY - 2, rTopX, neckY, strokeRgb, 2.0, 2.2);

  // Subtle vertical dry-brush fold accent inside right tunic
  drawBrushCurve(
    ctx,
    rTopX + 2,
    neckY + 14,
    midX + hemHalfW * 0.52,
    midY + 8,
    rBotX - 4,
    hemY - 5,
    strokeRgb,
    1.1,
    4.0,
  );
}

/**
 * Eyes, brows, mouth and a tear drawn from the scene's feeling, in the same small ink style.
 */
function drawExpressiveFace(
  ctx: CanvasRenderingContext2D,
  face: FaceParams,
  leftEyeX: number,
  rightEyeX: number,
  eyeY: number,
  isBlinking: boolean,
  timeSec: number,
  strokeRgb: string,
  eyeHex: string,
) {
  ctx.fillStyle = eyeHex;
  ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.5;

  // Eyes: open dots that narrow with the feeling, or closed lids
  const open = isBlinking ? 0 : face.eyeOpen;
  for (const ex of [leftEyeX, rightEyeX]) {
    if (open < 0.28) {
      // closed: a soft downward lid line (grief / quiet)
      ctx.beginPath();
      ctx.moveTo(ex - 2.5, eyeY - 0.2);
      ctx.quadraticCurveTo(ex, eyeY + 1.5, ex + 2.5, eyeY - 0.2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + (1 - open) * 0.7, 2.0, Math.max(0.9, 2.4 * open), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Brows: only when the feeling is clear, inner ends rise in sorrow/worry, drop in anger
  if (Math.abs(face.browInnerLift) > 0.12 || Math.abs(face.browRaise) > 0.12) {
    const baseY = eyeY - 5.6 - face.browRaise * 1.8;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    // left brow: outer (left) -> inner (right)
    ctx.moveTo(leftEyeX - 3.3, baseY + face.browInnerLift * 0.9);
    ctx.lineTo(leftEyeX + 2.7, baseY - face.browInnerLift * 2.1);
    // right brow: inner (left) -> outer (right)
    ctx.moveTo(rightEyeX - 2.7, baseY - face.browInnerLift * 2.1);
    ctx.lineTo(rightEyeX + 3.3, baseY + face.browInnerLift * 0.9);
    ctx.stroke();
  }

  // Mouth: smile / flat / frown, or a small open "o" when breathless or startled
  const mouthX = (leftEyeX + rightEyeX) / 2;
  const mouthY = eyeY + 7.8;
  ctx.lineWidth = 1.45;
  if (face.mouthOpen > 0.18) {
    ctx.beginPath();
    ctx.ellipse(mouthX, mouthY + 0.4, 1.6 + face.mouthOpen * 0.8, 1.1 + face.mouthOpen * 1.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const c = face.mouthCurve;
    ctx.beginPath();
    ctx.moveTo(mouthX - 2.9, mouthY - c * 1.1);
    ctx.quadraticCurveTo(mouthX, mouthY + c * 2.4, mouthX + 2.9, mouthY - c * 1.1);
    ctx.stroke();
  }

  // A single tear slowly running down the cheek
  if (face.tear > 0.05) {
    const cycle = (timeSec * 0.32) % 1;
    const fall = cycle * 11;
    const alpha = face.tear * (cycle < 0.85 ? 0.75 : (1 - cycle) * 5);
    const tx = leftEyeX - 1.2;
    const ty = eyeY + 3.2 + fall;
    ctx.fillStyle = `rgba(110, 145, 172, ${Math.max(0, alpha).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 3.2);
    ctx.quadraticCurveTo(tx + 2.1, ty, tx, ty + 2);
    ctx.quadraticCurveTo(tx - 2.1, ty, tx, ty - 3.2);
    ctx.fill();
  }
}

/**
 * Brushed round sketchbook head with organic variable-pressure ink contour, dry-brush echoes,
 * subtle inner ink wash, tiny low-set dot eyes, and minimal dash mouth.
 */
function drawSketchbookHead(
  ctx: CanvasRenderingContext2D,
  headX: number,
  headY: number,
  headR: number,
  tiltRad: number,
  lookX: number,
  lookY: number,
  timeSec: number,
  strokeRgb: string,
  eyeHex: string,
  fillBg: string,
) {
  const face = activeFace;
  ctx.save();
  if (face) {
    // body language: head sinks in sorrow, lifts in hope, trembles in fear
    const shakeX = face.tremble * Math.sin(timeSec * 23.7) * 0.8;
    const shakeY = face.tremble * Math.sin(timeSec * 19.3 + 1.1) * 0.5;
    ctx.translate(headX + shakeX, headY + face.headDrop + shakeY);
    ctx.rotate(tiltRad + face.headTilt);
    lookY += face.gazeY;
  } else {
    ctx.translate(headX, headY);
    ctx.rotate(tiltRad);
  }

  const blinkCycle = timeSec % 3.6;
  const isBlinking = timeSec > 0 && blinkCycle > 3.45 && blinkCycle < 3.57;

  // Base fill + soft sumi-ink cheek/chin shading
  ctx.fillStyle = fillBg;
  ctx.beginPath();
  ctx.ellipse(0, 0, headR * 1.02, headR * 0.96, 0, 0, Math.PI * 2);
  ctx.fill();

  const headShade = ctx.createRadialGradient(-headR * 0.3, -headR * 0.3, headR * 0.2, 0, 0, headR);
  headShade.addColorStop(0, `rgba(${strokeRgb}, 0)`);
  headShade.addColorStop(0.7, `rgba(${strokeRgb}, 0.04)`);
  headShade.addColorStop(1, `rgba(${strokeRgb}, 0.14)`);
  ctx.fillStyle = headShade;
  ctx.fill();

  // Variable-pressure brushed ring around head
  const ringSteps = 36;
  const outerPts: Array<[number, number]> = [];
  const innerPts: Array<[number, number]> = [];
  for (let i = 0; i <= ringSteps; i++) {
    const a = (i / ringSteps) * Math.PI * 2;
    const rx = headR * 1.02;
    const ry = headR * 0.96;
    const wobble = Math.sin(a * 3 + 0.7) * 0.55 + Math.cos(a * 5) * 0.35;
    const brushW = 1.65 + 0.85 * Math.sin(a - 0.8) + 0.25 * Math.sin(a * 4);
    const px = Math.cos(a) * (rx + wobble);
    const py = Math.sin(a) * (ry + wobble);
    const nx = Math.cos(a);
    const ny = Math.sin(a);
    outerPts.push([px + nx * brushW * 0.5, py + ny * brushW * 0.5]);
    innerPts.push([px - nx * brushW * 0.5, py - ny * brushW * 0.5]);
  }

  ctx.fillStyle = `rgba(${strokeRgb}, 0.93)`;
  ctx.beginPath();
  ctx.moveTo(outerPts[0][0], outerPts[0][1]);
  for (let i = 1; i <= ringSteps; i++) ctx.lineTo(outerPts[i][0], outerPts[i][1]);
  for (let i = ringSteps; i >= 0; i--) ctx.lineTo(innerPts[i][0], innerPts[i][1]);
  ctx.closePath();
  ctx.fill();

  // Overlapping expressive dry-brush echo stroke
  ctx.strokeStyle = `rgba(${strokeRgb}, 0.32)`;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.ellipse(1.1, -0.9, headR * 1.01, headR * 0.97, 0.12, 0.2, Math.PI * 1.9);
  ctx.stroke();

  // Tiny signature low-set dot eyes & soft mouth dash
  const leftEyeX = -7.2 + lookX;
  const rightEyeX = 5.6 + lookX;
  const eyeY = 6.2 + lookY;

  ctx.fillStyle = eyeHex;
  ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
  ctx.lineWidth = 1.5;

  if (face) {
    drawExpressiveFace(ctx, face, leftEyeX, rightEyeX, eyeY, isBlinking, timeSec, strokeRgb, eyeHex);
    ctx.restore();
    return;
  }

  if (isBlinking) {
    ctx.beginPath();
    ctx.moveTo(leftEyeX - 2.4, eyeY);
    ctx.quadraticCurveTo(leftEyeX, eyeY + 1.4, leftEyeX + 2.4, eyeY);
    ctx.moveTo(rightEyeX - 2.4, eyeY);
    ctx.quadraticCurveTo(rightEyeX, eyeY + 1.4, rightEyeX + 2.4, eyeY);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.ellipse(leftEyeX, eyeY, 2.0, 2.4, 0, 0, Math.PI * 2);
    ctx.ellipse(rightEyeX, eyeY, 2.0, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const mouthX = (leftEyeX + rightEyeX) / 2;
  const mouthY = eyeY + 7.5;
  ctx.lineWidth = 1.45;
  ctx.beginPath();
  ctx.moveTo(mouthX - 2.7, mouthY);
  ctx.quadraticCurveTo(mouthX, mouthY + 0.9, mouthX + 2.7, mouthY - 0.3);
  ctx.stroke();

  ctx.restore();
}

export function drawPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rand: () => number,
  darkMode = false,
) {
  if (darkMode) {
    ctx.fillStyle = '#151413';
    ctx.fillRect(0, 0, width, height);

    const vignette = ctx.createRadialGradient(
      width / 2,
      height * 0.55,
      width * 0.14,
      width / 2,
      height * 0.5,
      height * 0.78,
    );
    vignette.addColorStop(0, 'rgba(38, 35, 32, 0.62)');
    vignette.addColorStop(1, 'rgba(10, 9, 9, 0.92)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 380; i++) {
      const x = rand() * width;
      const y = rand() * height;
      const size = 0.6 + rand() * 1.2;
      ctx.fillStyle = `rgba(245, 239, 226, ${0.025 + rand() * 0.065})`;
      ctx.fillRect(x, y, size, size);
    }
    return;
  }

  // Rich warm cotton sketchbook paper base (#F5F0E6 Sıcak Krem Kağıt)
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#F5F0E6');
  baseGrad.addColorStop(0.55, '#F2ECDF');
  baseGrad.addColorStop(1, '#EBE2D0');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createRadialGradient(
    width / 2,
    height * 0.52,
    width * 0.22,
    width / 2,
    height * 0.5,
    height * 0.75,
  );
  vignette.addColorStop(0, 'rgba(255, 252, 245, 0.35)');
  vignette.addColorStop(0.75, 'rgba(237, 228, 208, 0.15)');
  vignette.addColorStop(1, 'rgba(198, 182, 156, 0.38)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  // Fine organic cotton-paper speckles & microscopic fibers
  for (let i = 0; i < 520; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const size = 0.6 + rand() * 1.1;
    ctx.fillStyle = `rgba(116, 98, 72, ${0.03 + rand() * 0.075})`;
    ctx.fillRect(x, y, size, size);
  }
  ctx.save();
  ctx.strokeStyle = 'rgba(128, 108, 82, 0.07)';
  ctx.lineWidth = 0.7;
  for (let f = 0; f < 32; f++) {
    const fx = rand() * width;
    const fy = rand() * height;
    const ang = rand() * Math.PI * 2;
    const flen = 3 + rand() * 7;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(ang) * flen, fy + Math.sin(ang) * flen);
    ctx.stroke();
  }

  // Soft outer deckled paper edge vignette
  ctx.strokeStyle = 'rgba(148, 130, 104, 0.2)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.restore();
}

export function drawWatercolorGlow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  accentSoft: string,
) {
  const grad = ctx.createRadialGradient(cx, cy, radius * 0.06, cx, cy, radius);
  grad.addColorStop(0, accentSoft);
  grad.addColorStop(0.55, accentSoft.replace('0.36', '0.16').replace('0.34', '0.16').replace('0.32', '0.16').replace('0.3', '0.14'));
  grad.addColorStop(1, 'rgba(245, 239, 226, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function drawAmbientParticles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  accentHex: string,
  darkMode = false,
  count = 18,
) {
  ctx.save();
  for (let i = 0; i < count; i++) {
    const seed = (i + 1) * 73.13;
    const baseX = ((Math.sin(seed * 1.7) * 0.5 + 0.5) * 0.86 + 0.07) * width;
    const baseY = ((Math.cos(seed * 2.3) * 0.5 + 0.5) * 0.74 + 0.16) * height;
    const driftX = Math.sin(timeSec * (0.45 + (i % 4) * 0.12) + seed) * 16;
    const driftY = -((timeSec * (13 + (i % 5) * 3.5) + seed * 10) % (height * 0.35));
    const px = baseX + driftX;
    let py = baseY + driftY;
    if (py < height * 0.16) py += height * 0.68;

    const pulse = 0.4 + 0.6 * Math.sin(timeSec * 1.9 + seed);
    const radius = (1.3 + (i % 3) * 0.85) * (width / 720);
    ctx.fillStyle = hexToRgba(accentHex, (darkMode ? 0.5 : 0.3) * pulse);
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws the graceful, delicate proportions matching the iconic sketchbook figures:
 * headR = 30, slender 122px legs, narrow tapered 86px tunic, fine double-pass pen limbs,
 * and expressive multi-beat choreography across all 6 poses.
 */
function drawSceneOneCharacter(
  ctx: CanvasRenderingContext2D,
  pose: string,
  prop: string,
  cx: number,
  groundY: number,
  rand: () => number,
  timeSec = 0,
  strokeRgb = '24, 24, 27',
  eyeHex = '#18181B',
  sceneProgress = 0.45,
  accentHex = '#D4943A',
  fillBg = '#F4EDE0',
): {handX: number; handY: number; propHandledInline?: boolean} {
  const headR = 30;
  const arcEase = smoothEase(sceneProgress);
  const entryEase = easeOutCubic(Math.min(1, sceneProgress / 0.22));
  const breath =
    Math.sin(timeSec * 1.9 * (activeFace?.breathRate ?? 1)) * 2.4 * (activeFace?.breathDepth ?? 1);

  // 1. SITTING CROSS-LEGGED (faithful to kintsugi_ref_two.jpg)
  if (pose === 'sitting_looking') {
    const reachWave = smoothEase(Math.max(0, Math.min(1, (sceneProgress - 0.2) / 0.55)));
    const settleLift = smoothEase(Math.max(0, (sceneProgress - 0.72) / 0.28));
    const sway = Math.sin(timeSec * 1.4) * 3.0;

    const charX = cx + 34;
    const hemY = groundY - 22;
    const neckX = charX - 9 + sway * 0.5 - reachWave * 11 + settleLift * 6;
    const neckY = hemY - 82 + breath * 0.65 + reachWave * 7 - settleLift * 5;
    const headX = neckX - 7;
    const headY = neckY - headR + 2 + Math.sin(timeSec * 1.4 - 0.4) * 1.8;
    const headTilt = lerp(-0.18, -0.3, reachWave) + settleLift * 0.14 + Math.sin(timeSec * 1.1) * 0.025;

    drawGroundSketchTicks(ctx, cx, groundY, 210, strokeRgb);

    // Sleek crossed pretzel legs
    const kneeLX = charX - 42;
    const kneeLY = groundY - 12;
    const kneeRX = charX + 42;
    const kneeRY = groundY - 12;

    drawInkLimb(ctx, charX - 10, hemY - 3, kneeLX, kneeLY, -3, strokeRgb, 1.9);
    drawInkLimb(ctx, kneeLX, kneeLY, charX + 12, groundY - 4, 2, strokeRgb, 1.85);
    drawInkLimb(ctx, charX + 10, hemY - 3, kneeRX, kneeRY, 3, strokeRgb, 1.9);
    drawInkLimb(ctx, kneeRX, kneeRY, charX - 12, groundY - 4, -2, strokeRgb, 1.85);
    drawInkFoot(ctx, charX + 14, groundY - 4, 1, 0.08, strokeRgb, fillBg);
    drawInkFoot(ctx, charX - 14, groundY - 4, -1, -0.08, strokeRgb, fillBg);

    drawSketchbookTunic(ctx, neckX, neckY, charX, hemY, 6.5, 20, strokeRgb, fillBg);

    const propX = cx - 64;
    const propY = groundY - 16;

    // Arms reaching gently toward knees / broken object
    const lHandX = lerp(charX - 20, propX + 34, reachWave * 0.72) + Math.sin(timeSec * 1.6) * 2.5;
    const lHandY = lerp(groundY - 14, propY - 6, reachWave * 0.72);
    drawInkLimb(ctx, neckX - 4, neckY + 5, (neckX + lHandX) / 2 - 4, (neckY + lHandY) / 2, -2, strokeRgb, 1.8);
    drawInkLimb(ctx, (neckX + lHandX) / 2 - 4, (neckY + lHandY) / 2, lHandX, lHandY, -1, strokeRgb, 1.75);

    const rHandX = charX - 2 + Math.sin(timeSec * 1.4) * 2;
    const rHandY = groundY - 14;
    drawInkLimb(ctx, neckX + 4, neckY + 5, charX + 20, hemY - 24, 3, strokeRgb, 1.8);
    drawInkLimb(ctx, charX + 20, hemY - 24, rHandX, rHandY, 2, strokeRgb, 1.75);

    drawSketchbookHead(
      ctx,
      headX,
      headY,
      headR,
      headTilt,
      -5,
      lerp(3.5, 0.5, settleLift),
      timeSec,
      strokeRgb,
      eyeHex,
      fillBg,
    );

    return {handX: propX, handY: propY};
  }

  // 2. KNEELING MENDING (faithful to kintsugi_ref_three.jpg: symmetric hunched posture cradling two halves)
  if (pose === 'kneeling_mending') {
    const pullTogether = smoothEase(Math.max(0, Math.min(1, (sceneProgress - 0.1) / 0.8)));
    const breatheShoulder = Math.sin(timeSec * 2.1) * 2.8;
    const quiver = Math.sin(timeSec * 4.5) * 0.8;

    const charX = cx;
    const kneeY = groundY - 3;
    const torsoTopY = groundY - 118 + breatheShoulder;
    const headX = charX + quiver * 0.4;
    const headY = torsoTopY + 12;

    drawGroundSketchTicks(ctx, cx, groundY, 220, strokeRgb);

    // Symmetrical kneeling legs folded neatly beneath
    drawInkLimb(ctx, charX - 22, groundY - 38, charX - 38, kneeY, -3, strokeRgb, 1.9);
    drawInkLimb(ctx, charX - 38, kneeY, charX - 78, kneeY - 6, 2, strokeRgb, 1.85);
    drawInkFoot(ctx, charX - 80, kneeY - 14, -1, -1.25, strokeRgb, fillBg);

    drawInkLimb(ctx, charX + 22, groundY - 38, charX + 38, kneeY, 3, strokeRgb, 1.9);
    drawInkLimb(ctx, charX + 38, kneeY, charX + 78, kneeY - 6, -2, strokeRgb, 1.85);
    drawInkFoot(ctx, charX + 80, kneeY - 14, 1, 1.25, strokeRgb, fillBg);

    // Hunched protective curved cape-like back/shoulders (matching kintsugi_ref_three.jpg)
    ctx.save();
    ctx.fillStyle = fillBg;
    ctx.beginPath();
    ctx.moveTo(charX - 46, groundY - 36);
    ctx.bezierCurveTo(charX - 44, torsoTopY - 6, charX + 44, torsoTopY - 6, charX + 46, groundY - 36);
    ctx.quadraticCurveTo(charX, groundY - 30, charX - 46, groundY - 36);
    ctx.closePath();
    ctx.fill();

    // Soft charcoal inner-shoulder shading
    const hunchShade = ctx.createRadialGradient(charX, torsoTopY + 46, 12, charX, torsoTopY + 42, 62);
    hunchShade.addColorStop(0, `rgba(${strokeRgb}, 0.02)`);
    hunchShade.addColorStop(1, `rgba(${strokeRgb}, 0.18)`);
    ctx.fillStyle = hunchShade;
    ctx.fill();

    ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // Inner fold lines
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.42)`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(charX - 18, torsoTopY + 14);
    ctx.quadraticCurveTo(charX - 26, groundY - 60, charX - 24, groundY - 36);
    ctx.moveTo(charX + 18, torsoTopY + 14);
    ctx.quadraticCurveTo(charX + 26, groundY - 60, charX + 24, groundY - 36);
    ctx.stroke();
    ctx.restore();

    // Glowing split amber heart/seam between the two broken halves
    const gap = lerp(11, 2.5, pullTogether);
    const bowlCenterY = groundY - 56 + breatheShoulder * 0.4;
    const shimmer = 0.72 + 0.28 * Math.sin(timeSec * 3.0);

    drawWatercolorGlow(
      ctx,
      charX,
      bowlCenterY,
      54 + pullTogether * 16,
      hexToRgba(accentHex, 0.34 * shimmer),
    );

    // If prop is bowl-related (default Kintsugi), draw the iconic two broken halves held together!
    const isBowlProp = prop.startsWith('bowl');
    if (isBowlProp) {
      ctx.save();
      ctx.fillStyle = fillBg;
      ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
      ctx.lineWidth = 1.9;

      // Left broken half
      ctx.beginPath();
      ctx.moveTo(charX - 36 - gap, bowlCenterY - 14);
      ctx.lineTo(charX - 4 - gap, bowlCenterY - 16);
      ctx.lineTo(charX - 1 - gap, bowlCenterY - 4);
      ctx.lineTo(charX - 6 - gap, bowlCenterY + 6);
      ctx.lineTo(charX - 2 - gap, bowlCenterY + 20);
      ctx.quadraticCurveTo(charX - 26 - gap, bowlCenterY + 20, charX - 36 - gap, bowlCenterY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right broken half
      ctx.beginPath();
      ctx.moveTo(charX + 36 + gap, bowlCenterY - 14);
      ctx.lineTo(charX + 4 + gap, bowlCenterY - 16);
      ctx.lineTo(charX + 2 + gap, bowlCenterY - 3);
      ctx.lineTo(charX + 6 + gap, bowlCenterY + 7);
      ctx.lineTo(charX + 2 + gap, bowlCenterY + 20);
      ctx.quadraticCurveTo(charX + 26 + gap, bowlCenterY + 20, charX + 36 + gap, bowlCenterY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing amber seam line between halves
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = accentHex;
      ctx.shadowBlur = 10 * shimmer;
      ctx.beginPath();
      ctx.moveTo(charX, bowlCenterY - 15);
      ctx.lineTo(charX - 2, bowlCenterY - 2);
      ctx.lineTo(charX + 2, bowlCenterY + 8);
      ctx.lineTo(charX, bowlCenterY + 19);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Small shards on the ground below
      const shards = [
        [charX - 48, groundY - 4, charX - 26, groundY - 8, charX - 30, groundY + 2],
        [charX - 14, groundY - 10, charX + 4, groundY - 12, charX + 1, groundY - 3],
        [charX + 18, groundY - 6, charX + 34, groundY - 8, charX + 28, groundY + 1],
      ];
      ctx.fillStyle = fillBg;
      ctx.strokeStyle = `rgba(${strokeRgb}, 0.88)`;
      ctx.lineWidth = 1.6;
      shards.forEach(([x1, y1, x2, y2, x3, y3]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      ctx.restore();
    }

    // Arms wrapping forward to hold the two halves
    drawInkLimb(ctx, charX - 30, torsoTopY + 18, charX - 38, bowlCenterY - 10, -4, strokeRgb, 1.8);
    drawInkLimb(ctx, charX - 38, bowlCenterY - 10, charX - 22 - gap, bowlCenterY + 4, -2, strokeRgb, 1.75);

    drawInkLimb(ctx, charX + 30, torsoTopY + 18, charX + 38, bowlCenterY - 10, 4, strokeRgb, 1.8);
    drawInkLimb(ctx, charX + 38, bowlCenterY - 10, charX + 22 + gap, bowlCenterY + 4, 2, strokeRgb, 1.75);

    drawSketchbookHead(
      ctx,
      headX,
      headY,
      headR * 0.96,
      Math.sin(timeSec * 1.4) * 0.03,
      0,
      9,
      timeSec,
      strokeRgb,
      eyeHex,
      fillBg,
    );

    return {
      handX: charX,
      handY: bowlCenterY,
      propHandledInline: isBowlProp,
    };
  }

  // 3. DESK CREATING (faithful to kintsugi_ref_four.jpg: 3D sketchbook table, chair, lacquer jar & brush)
  if (pose === 'desk_creating') {
    const tableTopY = groundY - 110;
    const tableFrontY = tableTopY + 14;
    const brushSweepX = Math.sin(timeSec * 2.6) * 11;
    const brushSweepY = Math.cos(timeSec * 2.6) * 4;

    drawGroundSketchTicks(ctx, cx, groundY, 270, strokeRgb);

    // 3D Desk Back Legs & Chair Frame (behind character legs)
    sketchLine(ctx, cx - 102, tableFrontY + 8, cx - 100, groundY - 14, rand, true, strokeRgb, 1.8);
    sketchLine(ctx, cx + 68, tableFrontY + 6, cx + 66, groundY - 16, rand, true, strokeRgb, 1.8);

    // Chair seat & legs (right-center behind table)
    const chairX = cx + 28;
    const seatY = groundY - 64;
    sketchLine(ctx, chairX - 38, seatY, chairX + 36, seatY - 3, rand, true, strokeRgb, 1.8);
    sketchLine(ctx, chairX - 34, seatY + 4, chairX - 34, groundY - 4, rand, false, strokeRgb, 1.6);
    sketchLine(ctx, chairX + 30, seatY, chairX + 30, groundY - 10, rand, false, strokeRgb, 1.6);

    // Seated delicate legs extending neatly under desk
    const hipY = seatY - 2;
    drawInkLimb(ctx, chairX - 4, hipY, cx - 12, hipY + 8, -2, strokeRgb, 1.9);
    drawInkLimb(ctx, cx - 12, hipY + 8, cx - 18, groundY - 5, 2, strokeRgb, 1.85);
    drawInkFoot(ctx, cx - 20, groundY - 5, -1, 0.08, strokeRgb, fillBg);

    drawInkLimb(ctx, chairX + 8, hipY, cx + 4, hipY + 10, 2, strokeRgb, 1.9);
    drawInkLimb(ctx, cx + 4, hipY + 10, cx - 2, groundY - 2, 2, strokeRgb, 1.85);
    drawInkFoot(ctx, cx - 4, groundY - 2, -1, 0.08, strokeRgb, fillBg);

    // Character torso behind desk
    const neckX = chairX - 16 + Math.sin(timeSec * 1.4) * 2.5;
    const neckY = tableTopY - 82 + breath * 0.7;
    const headX = neckX - 7;
    const headY = neckY - headR + 2 + Math.sin(timeSec * 1.4 - 0.5) * 1.8;

    drawSketchbookTunic(ctx, neckX, neckY, chairX, tableTopY + 2, 6.5, 19, strokeRgb, fillBg);

    // 3D Wooden Tabletop Surface (drawn crisp over lower torso/thighs)
    ctx.save();
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
    ctx.lineWidth = 1.95;
    ctx.beginPath();
    ctx.moveTo(cx - 135, tableTopY + 14);
    ctx.lineTo(cx - 72, tableTopY - 10);
    ctx.lineTo(cx + 118, tableTopY + 2);
    ctx.lineTo(cx + 58, tableTopY + 28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tabletop thickness bevel
    ctx.beginPath();
    ctx.moveTo(cx - 135, tableTopY + 14);
    ctx.lineTo(cx + 58, tableTopY + 28);
    ctx.lineTo(cx + 58, tableTopY + 37);
    ctx.lineTo(cx - 135, tableTopY + 23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + 58, tableTopY + 28);
    ctx.lineTo(cx + 118, tableTopY + 2);
    ctx.lineTo(cx + 118, tableTopY + 10);
    ctx.lineTo(cx + 58, tableTopY + 37);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Desk Front Legs (drawn cleanly down to floor)
    sketchLine(ctx, cx - 124, tableTopY + 24, cx - 122, groundY - 4, rand, true, strokeRgb, 2.0);
    sketchLine(ctx, cx - 115, tableTopY + 24, cx - 113, groundY - 4, rand, false, strokeRgb, 1.5);
    sketchLine(ctx, cx + 54, tableTopY + 37, cx + 52, groundY + 6, rand, true, strokeRgb, 2.0);
    sketchLine(ctx, cx + 63, tableTopY + 34, cx + 61, groundY + 5, rand, false, strokeRgb, 1.5);
    sketchLine(ctx, cx + 108, tableTopY + 12, cx + 106, groundY - 8, rand, true, strokeRgb, 1.9);

    // Small amber lacquer jar on right side of desk (like kintsugi_ref_four.jpg)
    const jarX = cx + 68;
    const jarY = tableTopY + 4;
    ctx.save();
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.roundRect(jarX - 10, jarY - 18, 20, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hexToRgba(accentHex, 0.72);
    ctx.fillRect(jarX - 8, jarY - 8, 16, 10);
    ctx.strokeRect(jarX - 7, jarY - 22, 14, 4);
    ctx.restore();

    // Focal prop positioned on left-center of tabletop
    const propX = cx - 32;
    const propY = tableTopY - 2;

    // Left steadying hand holding side of bowl + right hand holding paintbrush
    drawInkLimb(ctx, neckX + 5, neckY + 8, propX + 28, propY + 2, 4, strokeRgb, 1.8);

    const brushHandX = propX - 2 + brushSweepX;
    const brushHandY = propY - 24 + brushSweepY;
    const elbowLX = (neckX - 5 + brushHandX) / 2 - 4;
    const elbowLY = (neckY + 8 + brushHandY) / 2 + 6;
    drawInkLimb(ctx, neckX - 5, neckY + 8, elbowLX, elbowLY, -3, strokeRgb, 1.8);
    drawInkLimb(ctx, elbowLX, elbowLY, brushHandX, brushHandY, -2, strokeRgb, 1.75);

    // Delicate wooden/ink brush held by right hand pointing into bowl
    sketchLine(
      ctx,
      brushHandX - 12,
      brushHandY - 22,
      brushHandX + 5,
      brushHandY + 14,
      rand,
      false,
      strokeRgb,
      1.9,
    );
    if (timeSec > 0) {
      ctx.save();
      ctx.fillStyle = hexToRgba(accentHex, 0.8 + 0.2 * Math.sin(timeSec * 5));
      ctx.beginPath();
      ctx.arc(brushHandX + 5, brushHandY + 14, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawSketchbookHead(
      ctx,
      headX,
      headY,
      headR,
      -0.18 + Math.sin(timeSec * 1.4) * 0.025,
      -5 + brushSweepX * 0.15,
      4.5,
      timeSec,
      strokeRgb,
      eyeHex,
      fillBg,
    );

    return {handX: propX, handY: propY};
  }

  // 4. UPRIGHT POSES: 'standing_holding' | 'walking_contemplating' | 'looking_up_light'
  const isWalking = pose === 'walking_contemplating';
  const isLookingUp = pose === 'looking_up_light';

  const walkXTravel = isWalking ? lerp(65, -65, arcEase) : lerp(14, 0, entryEase);
  const charX = cx + 16 + walkXTravel;

  const walkCycle = isWalking ? timeSec * 3.0 : 0;
  const walkBob = isWalking ? Math.abs(Math.sin(walkCycle)) * 7 : 0;
  const bodySway = isWalking
    ? Math.sin(walkCycle) * 3.5
    : Math.sin(timeSec * 1.15) * 3.0;

  const footY = groundY;
  const hemY = footY - 118 - walkBob;
  const neckY = hemY - 86 + breath * 0.7 - walkBob * 0.35;
  const neckX = charX + bodySway * 0.45 - (isWalking ? 6 : isLookingUp ? lerp(4, -5, arcEase) : 2);
  const headX = neckX - (isLookingUp ? 0 : 1.5);
  const headY =
    neckY -
    headR +
    1 +
    Math.sin(timeSec * 1.9 - 0.5) * 1.8 -
    (isLookingUp ? lerp(0, 6, arcEase) : 0);

  drawGroundSketchTicks(ctx, charX, footY, 120, strokeRgb);

  // Subtle flowing ground dashes while walking
  if (isWalking && timeSec > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.28)`;
    ctx.lineWidth = 1.2;
    for (let p = 0; p < 5; p++) {
      const px = cx - 120 + ((timeSec * 75 + p * 60) % 240);
      const py = footY + 8 + (p % 2) * 3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 9, py);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Slender delicate pen-sketch legs
  if (isWalking) {
    const stride = Math.sin(walkCycle);
    const liftA = Math.max(0, Math.cos(walkCycle)) * 16;
    const liftB = Math.max(0, -Math.cos(walkCycle)) * 16;

    const footAX = charX + stride * 30;
    const footAY = footY - 3 - liftA * 0.65;
    const kneeAX = (charX + footAX) / 2 - 5;
    const kneeAY = (hemY + footAY) / 2 - liftA * 0.3;

    const footBX = charX - stride * 30;
    const footBY = footY - 3 - liftB * 0.65;
    const kneeBX = (charX + footBX) / 2 - 5;
    const kneeBY = (hemY + footBY) / 2 - liftB * 0.3;

    drawInkLimb(ctx, charX - 6, hemY, kneeAX, kneeAY, -2, strokeRgb, 1.9);
    drawInkLimb(ctx, kneeAX, kneeAY, footAX, footAY, 1.5, strokeRgb, 1.85);
    drawInkFoot(ctx, footAX, footAY, -1, stride * 0.14, strokeRgb, fillBg);

    drawInkLimb(ctx, charX + 8, hemY, kneeBX, kneeBY, 2, strokeRgb, 1.9);
    drawInkLimb(ctx, kneeBX, kneeBY, footBX, footBY, 1.5, strokeRgb, 1.85);
    drawInkFoot(ctx, footBX, footBY, -1, -stride * 0.14, strokeRgb, fillBg);
  } else {
    const footLX = charX - 13 + bodySway * 0.15;
    const footRX = charX + 12 + bodySway * 0.15;
    drawInkLimb(ctx, charX - 8, hemY, footLX - 1, (hemY + footY) / 2, -1.5, strokeRgb, 1.9);
    drawInkLimb(ctx, footLX - 1, (hemY + footY) / 2, footLX, footY - 3, 1.2, strokeRgb, 1.85);

    drawInkLimb(ctx, charX + 8, hemY, footRX + 1, (hemY + footY) / 2, 1.5, strokeRgb, 1.9);
    drawInkLimb(ctx, footRX + 1, (hemY + footY) / 2, footRX, footY - 3, -1.2, strokeRgb, 1.85);

    drawInkFoot(ctx, footLX, footY - 3, -1, 0.04, strokeRgb, fillBg);
    drawInkFoot(ctx, footRX, footY - 3, -1, 0.04, strokeRgb, fillBg);
  }

  drawSketchbookTunic(ctx, neckX, neckY, charX, hemY, 6.5, 19, strokeRgb, fillBg);

  let handX = neckX - 42;
  let handY = neckY + 42;

  if (isWalking) {
    const swing = Math.sin(walkCycle) * 20;
    const lX = neckX - 12 - swing;
    const lY = hemY - 12 - Math.abs(swing) * 0.22;
    const rX = neckX + 14 + swing;
    const rY = hemY - 14 - Math.abs(swing) * 0.22;

    drawInkLimb(ctx, neckX - 4, neckY + 6, (neckX + lX) / 2 - 3, (neckY + lY) / 2 + 4, -2, strokeRgb, 1.8);
    drawInkLimb(ctx, (neckX + lX) / 2 - 3, (neckY + lY) / 2 + 4, lX, lY, -1.5, strokeRgb, 1.75);

    drawInkLimb(ctx, neckX + 4, neckY + 6, (neckX + rX) / 2 + 3, (neckY + rY) / 2 + 4, 2, strokeRgb, 1.8);
    drawInkLimb(ctx, (neckX + rX) / 2 + 3, (neckY + rY) / 2 + 4, rX, rY, 1.5, strokeRgb, 1.75);

    handX = lX - 8;
    handY = lY - 10;
  } else if (isLookingUp) {
    const raiseArc = smoothEase(Math.max(0, (sceneProgress - 0.12) / 0.78));
    handX = neckX - 38 - raiseArc * 14;
    handY = lerp(neckY + 44, neckY - 26, raiseArc) + Math.sin(timeSec * 1.6) * 3;
    const elbowLX = (neckX - 4 + handX) / 2 - 4;
    const elbowLY = (neckY + 6 + handY) / 2 + 10;

    drawInkLimb(ctx, neckX - 4, neckY + 6, elbowLX, elbowLY, -3, strokeRgb, 1.8);
    drawInkLimb(ctx, elbowLX, elbowLY, handX, handY, -1.5, strokeRgb, 1.75);

    const rHandX = neckX + 18 + raiseArc * 8;
    const rHandY = lerp(hemY - 6, hemY - 20, raiseArc) + Math.sin(timeSec * 1.5) * 2.5;
    drawInkLimb(ctx, neckX + 4, neckY + 6, neckX + 16, neckY + 40, 3, strokeRgb, 1.8);
    drawInkLimb(ctx, neckX + 16, neckY + 40, rHandX, rHandY, 2, strokeRgb, 1.75);
  } else {
    // standing_holding: delicate posture holding bowl gently (matching kintsugi_scene_one & five)
    const liftArc = lerp(10, -10, arcEase) + Math.sin(timeSec * 1.8) * 3.0;
    handX = neckX - 38 - lerp(0, 4, arcEase);
    handY = neckY + 34 + liftArc;

    const elbowLX = neckX - 18;
    const elbowLY = neckY + 40 + liftArc * 0.45;
    const elbowRX = neckX + 18;
    const elbowRY = neckY + 42 + liftArc * 0.45;

    drawInkLimb(ctx, neckX - 4, neckY + 6, elbowLX, elbowLY, -3, strokeRgb, 1.8);
    drawInkLimb(ctx, elbowLX, elbowLY, handX + 4, handY + 12, -1.5, strokeRgb, 1.75);

    drawInkLimb(ctx, neckX + 4, neckY + 6, elbowRX, elbowRY, 4, strokeRgb, 1.8);
    drawInkLimb(ctx, elbowRX, elbowRY, handX + 14, handY + 15, 2, strokeRgb, 1.75);
  }

  const headTilt = isLookingUp
    ? lerp(-0.1, 0.24, arcEase) + Math.sin(timeSec * 1.4) * 0.025
    : isWalking
      ? -0.07 + Math.sin(walkCycle * 0.5) * 0.035
      : lerp(-0.14, 0.02, arcEase) + Math.sin(timeSec * 1.35) * 0.025;

  const lookX = isLookingUp ? -2 : -5;
  const lookY = isLookingUp ? lerp(2, -7, arcEase) : lerp(3, 1, arcEase);

  drawSketchbookHead(
    ctx,
    headX,
    headY,
    headR,
    headTilt,
    lookX,
    lookY,
    timeSec,
    strokeRgb,
    eyeHex,
    fillBg,
  );

  return {handX, handY};
}

/**
 * Rich, finely inked & watercolor-tinted illustrated symbolic objects
 * calibrated to match the delicate proportions of the sketchbook character.
 */
function drawSymbolicProp(
  ctx: CanvasRenderingContext2D,
  prop: string,
  x: number,
  y: number,
  accentHex: string,
  rand: () => number,
  timeSec = 0,
  strokeRgb = '24, 24, 27',
  fillBg = '#F4EDE0',
  sceneProgress = 0.45,
) {
  ctx.save();
  const shimmer = 0.65 + 0.35 * Math.sin(timeSec * 2.6);
  const arcEase = smoothEase(sceneProgress);

  drawWatercolorGlow(
    ctx,
    x,
    y + 4,
    prop === 'bowl_gold' ? 62 + shimmer * 10 : 48,
    hexToRgba(accentHex, prop === 'bowl_gold' ? 0.36 : 0.26),
  );

  if (prop === 'bowl_broken') {
    const j = Math.sin(timeSec * 2.0) * 0.6;
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.85;

    ctx.beginPath();
    ctx.moveTo(x - 30, y - 4 + j);
    ctx.bezierCurveTo(x - 28, y + 18, x + 5, y + 20, x + 16, y + 4);
    ctx.lineTo(x + 8, y - 2);
    ctx.lineTo(x + 14, y - 8);
    ctx.quadraticCurveTo(x - 8, y - 11, x - 30, y - 4 + j);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner curved rim
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.45)`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(x - 8, y - 4 + j, 20, 5.2, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Subtle pen hatching on left bowl shadow
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.32)`;
    ctx.lineWidth = 0.9;
    for (let h = 0; h < 4; h++) {
      ctx.beginPath();
      ctx.moveTo(x - 27 + h * 2, y + 2 + h * 3);
      ctx.lineTo(x - 19 + h * 2, y + 4 + h * 3);
      ctx.stroke();
    }

    const shards = [
      [x + 22, y + 6, x + 36, y + 3, x + 31, y + 12],
      [x - 36, y + 10, x - 20, y + 7, x - 25, y + 16],
      [x + 6, y + 16, x + 20, y + 13, x + 15, y + 21],
    ];
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.88)`;
    ctx.lineWidth = 1.5;
    shards.forEach(([x1, y1, x2, y2, x3, y3]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  } else if (prop === 'boulder_hill') {
    sketchLine(ctx, x - 110, y + 86, x + 145, y - 32, rand, true, strokeRgb, 1.9);
    const rollOffset = lerp(-12, 14, arcEase);
    const bx = x - 18 + rollOffset;
    const by = y - 8 - rollOffset * 0.44;
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(bx, by, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.25)`;
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(bx, by, 24 - i * 3, 0.2, 1.35);
      ctx.stroke();
    }
  } else if (prop === 'lantern_light') {
    const swing = Math.sin(timeSec * 2.2) * 5;
    sketchLine(ctx, x, y - 26, x + swing, y - 10, rand, true, strokeRgb, 1.7);
    ctx.fillStyle = hexToRgba(accentHex, 0.22 * shimmer);
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(x + swing - 11, y - 10, 22, 27, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.ellipse(x + swing, y + 4, 3.6, 6.2 + Math.sin(timeSec * 5) * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'sun_leaves') {
    sketchCircle(ctx, x + 64, y - 165, 22, rand, strokeRgb, 1.7);
    for (let i = 0; i < 5; i++) {
      const sway = Math.sin(timeSec * 1.7 + i) * 5;
      sketchLine(ctx, x + 38 + i * 13, y - 135, x - 10 + i * 20 + sway, y - 68, rand, false, strokeRgb, 1.5);
    }
  } else if (prop === 'hourglass') {
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.8;
    sketchLine(ctx, x - 16, y - 22, x + 16, y - 22, rand, true, strokeRgb, 2.0);
    sketchLine(ctx, x - 16, y + 22, x + 16, y + 22, rand, true, strokeRgb, 2.0);
    ctx.beginPath();
    ctx.moveTo(x - 13, y - 22);
    ctx.quadraticCurveTo(x - 11, y - 3, x, y);
    ctx.quadraticCurveTo(x - 11, y + 3, x - 13, y + 22);
    ctx.moveTo(x + 13, y - 22);
    ctx.quadraticCurveTo(x + 11, y - 3, x, y);
    ctx.quadraticCurveTo(x + 11, y + 3, x + 13, y + 22);
    ctx.stroke();

    ctx.fillStyle = hexToRgba(accentHex, 0.78);
    const bottomH = lerp(4, 14, arcEase);
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 20);
    ctx.lineTo(x + 10, y + 20);
    ctx.lineTo(x, y + 20 - bottomH);
    ctx.closePath();
    ctx.fill();

    const grainY = y - 3 + ((timeSec * 24) % 22);
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(x, grainY, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'book_pages') {
    const pageLift = Math.sin(timeSec * 2.2) * 3.0;
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(x - 28, y - 16 - pageLift * 0.3);
    ctx.quadraticCurveTo(x - 14, y - 20, x, y - 12);
    ctx.quadraticCurveTo(x + 14, y - 20, x + 28, y - 16 + pageLift * 0.3);
    ctx.lineTo(x + 28, y + 4);
    ctx.quadraticCurveTo(x + 14, y, x, y + 8);
    ctx.quadraticCurveTo(x - 14, y, x - 28, y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    sketchLine(ctx, x, y - 12, x, y + 8, rand, false, strokeRgb, 1.5);
  } else if (prop === 'flower_bloom') {
    const sway = Math.sin(timeSec * 1.8) * 3.5;
    const bloomOpen = lerp(0.58, 1.0, arcEase);
    sketchLine(ctx, x, y + 20, x + sway, y - 14, rand, true, strokeRgb, 1.8);
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.6;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2 - Math.PI / 2;
      const px = x + sway + Math.cos(a) * 8 * bloomOpen;
      const py = y - 22 + Math.sin(a) * 8 * bloomOpen;
      ctx.beginPath();
      ctx.arc(px, py, 5.5 * bloomOpen, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(x + sway, y - 22, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'mirror_reflection') {
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    ctx.roundRect(x - 18, y - 38, 36, 60, [18, 18, 4, 4]);
    ctx.fill();
    ctx.stroke();
    const sheenY = y - 26 + ((timeSec * 20) % 40);
    ctx.strokeStyle = hexToRgba(accentHex, 0.55);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 11, sheenY + 8);
    ctx.lineTo(x + 11, sheenY);
    ctx.stroke();
  } else if (prop === 'compass_needle') {
    // Classic hand-inked compass with gently swinging golden north needle
    const needleAngle = -Math.PI / 4 + Math.sin(timeSec * 1.9) * 0.28;
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = `rgba(${strokeRgb}, 0.35)`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, Math.PI * 2);
    ctx.stroke();

    // Cardinal tick marks
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14);
      ctx.lineTo(x + Math.cos(a) * 19, y + Math.sin(a) * 19);
      ctx.stroke();
    }

    // Swinging needle (golden north tip + ink south tail)
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(needleAngle);
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-4.2, 0);
    ctx.lineTo(4.2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(${strokeRgb}, 0.72)`;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(-3.6, 0);
    ctx.lineTo(3.6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (prop === 'lighthouse_beam') {
    // Tapered lighthouse casting sweeping amber beam
    const sweep = Math.sin(timeSec * 1.4) * 12;
    const beamGrad = ctx.createLinearGradient(x, y - 22, x + 56, y - 28 + sweep);
    beamGrad.addColorStop(0, hexToRgba(accentHex, 0.42 * shimmer));
    beamGrad.addColorStop(1, 'rgba(244, 237, 224, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 24);
    ctx.lineTo(x + 62, y - 42 + sweep);
    ctx.lineTo(x + 62, y - 6 + sweep);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 20);
    ctx.lineTo(x - 7, y - 16);
    ctx.lineTo(x + 7, y - 16);
    ctx.lineTo(x + 13, y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lantern dome
    ctx.fillStyle = hexToRgba(accentHex, 0.55);
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 27, 12, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 27);
    ctx.lineTo(x, y - 35);
    ctx.lineTo(x + 8, y - 27);
    ctx.closePath();
    ctx.fillStyle = `rgba(${strokeRgb}, 0.85)`;
    ctx.fill();
  } else if (prop === 'balance_scale') {
    // Classical balance scales gently finding equilibrium
    const tilt = Math.sin(timeSec * 1.6) * 0.14 * (1 - arcEase * 0.65);
    sketchLine(ctx, x, y + 20, x, y - 20, rand, true, strokeRgb, 1.9);
    sketchLine(ctx, x - 14, y + 20, x + 14, y + 20, rand, true, strokeRgb, 2.0);
    const lx = x - Math.cos(tilt) * 24;
    const ly = y - 16 - Math.sin(tilt) * 24;
    const rx = x + Math.cos(tilt) * 24;
    const ry = y - 16 + Math.sin(tilt) * 24;
    sketchLine(ctx, lx, ly, rx, ry, rand, true, strokeRgb, 1.9);

    [
      {px: lx, py: ly, highlight: false},
      {px: rx, py: ry, highlight: true},
    ].forEach(({px, py, highlight}) => {
      sketchLine(ctx, px, py, px - 8, py + 18, rand, false, strokeRgb, 1.2);
      sketchLine(ctx, px, py, px + 8, py + 18, rand, false, strokeRgb, 1.2);
      ctx.fillStyle = highlight ? hexToRgba(accentHex, 0.4) : fillBg;
      ctx.strokeStyle = `rgba(${strokeRgb}, 0.88)`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py + 18, 9.5, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  } else if (prop === 'key_threshold') {
    // Ornate symbolic key glowing gently
    const floatY = Math.sin(timeSec * 2.0) * 2.5;
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.arc(x - 14, y + floatY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hexToRgba(accentHex, 0.55);
    ctx.beginPath();
    ctx.arc(x - 14, y + floatY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Key shaft & teeth
    sketchLine(ctx, x - 4, y + floatY, x + 24, y + floatY, rand, true, strokeRgb, 2.0);
    sketchLine(ctx, x + 15, y + floatY, x + 15, y + floatY + 9, rand, false, strokeRgb, 1.8);
    sketchLine(ctx, x + 22, y + floatY, x + 22, y + floatY + 11, rand, false, strokeRgb, 1.8);
  } else if (prop === 'paper_boat') {
    // Minimalist origami paper boat gliding on gentle water ripples
    const bob = Math.sin(timeSec * 2.2) * 2.4;
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    ctx.moveTo(x - 28, y + 4 + bob);
    ctx.lineTo(x + 28, y + 4 + bob);
    ctx.lineTo(x + 17, y + 16 + bob);
    ctx.lineTo(x - 17, y + 16 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Origami sail
    ctx.fillStyle = hexToRgba(accentHex, 0.28);
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 4 + bob);
    ctx.lineTo(x, y - 22 + bob);
    ctx.lineTo(x + 14, y + 4 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft water reflection lines
    ctx.strokeStyle = hexToRgba(accentHex, 0.55);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x - 22, y + 21);
    ctx.lineTo(x + 22, y + 21);
    ctx.moveTo(x - 12, y + 25);
    ctx.lineTo(x + 12, y + 25);
    ctx.stroke();
  } else if (prop === 'mask_truth') {
    // Minimalist theatrical mask held slightly aside with warm glow behind
    const shift = Math.sin(timeSec * 1.7) * 2.2;
    drawWatercolorGlow(ctx, x + 6, y - 2, 32, hexToRgba(accentHex, 0.32 * shimmer));
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(x - 17, y - 16 + shift);
    ctx.quadraticCurveTo(x, y - 22 + shift, x + 17, y - 16 + shift);
    ctx.bezierCurveTo(x + 18, y + 6 + shift, x + 9, y + 18 + shift, x, y + 21 + shift);
    ctx.bezierCurveTo(x - 9, y + 18 + shift, x - 18, y + 6 + shift, x - 17, y - 16 + shift);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Calm eye slits & faint serene smile
    ctx.fillStyle = `rgba(${strokeRgb}, 0.85)`;
    ctx.beginPath();
    ctx.ellipse(x - 6, y - 4 + shift, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 6, y - 4 + shift, 3.2, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.72)`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(x, y + 6 + shift, 6, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (prop === 'mountain_flag') {
    // Small summit peak with gently waving golden pennant
    const wave = Math.sin(timeSec * 3.4) * 3.2;
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.88)`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 32, y + 20);
    ctx.lineTo(x, y - 8);
    ctx.lineTo(x + 32, y + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    sketchLine(ctx, x, y - 8, x, y - 34, rand, true, strokeRgb, 1.9);
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(x, y - 34);
    ctx.quadraticCurveTo(x + 12, y - 31 + wave, x + 22, y - 27 + wave * 0.6);
    ctx.lineTo(x, y - 21);
    ctx.closePath();
    ctx.fill();
  } else if (prop === 'heart_thread') {
    // Glowing red/amber connecting thread looping between two serene points
    const pulseR = 1 + 0.08 * Math.sin(timeSec * 2.4);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.2;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 8 * shimmer;
    ctx.beginPath();
    ctx.moveTo(x - 28, y + 8);
    ctx.bezierCurveTo(x - 14, y - 22, x + 14, y + 22, x + 28, y - 6);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Small intertwined warm heart knot in center
    ctx.fillStyle = hexToRgba(accentHex, 0.78);
    ctx.beginPath();
    ctx.arc(x - 4 * pulseR, y - 1, 5.2 * pulseR, 0, Math.PI * 2);
    ctx.arc(x + 4 * pulseR, y - 1, 5.2 * pulseR, 0, Math.PI * 2);
    ctx.moveTo(x - 9 * pulseR, y + 1);
    ctx.lineTo(x, y + 11 * pulseR);
    ctx.lineTo(x + 9 * pulseR, y + 1);
    ctx.fill();
  } else if (prop === 'tea_bowl') {
    // Minimalist Japanese ceramic tea cup with gently rising steam wisps
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(x - 22, y - 4);
    ctx.bezierCurveTo(x - 20, y + 18, x + 20, y + 18, x + 22, y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hexToRgba(accentHex, 0.25);
    ctx.beginPath();
    ctx.ellipse(x, y - 4, 22, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(x, y + 13.5, 9, 2.3, 0, 0, Math.PI);
    ctx.stroke();

    // 3 soft animated steam curls
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.36)`;
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s++) {
      const sx = x + s * 9;
      const sway = Math.sin(timeSec * 1.9 + s * 1.4) * 4;
      ctx.beginPath();
      ctx.moveTo(sx, y - 14);
      ctx.bezierCurveTo(sx - 5 + sway, y - 28, sx + 5 - sway, y - 42, sx + sway * 0.6, y - 58);
      ctx.stroke();
    }
  } else if (prop === 'candle_flame') {
    const flicker = Math.sin(timeSec * 6.5) * 1.8;
    drawWatercolorGlow(ctx, x, y - 28, 36 * shimmer, hexToRgba(accentHex, 0.34));
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.88)`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(x - 8, y - 12, 16, 30, 3);
    ctx.fill();
    ctx.stroke();

    // Wick & glowing flame teardrop
    ctx.beginPath();
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x, y - 18);
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.moveTo(x, y - 18);
    ctx.quadraticCurveTo(x - 7, y - 26, x + flicker * 0.4, y - 37);
    ctx.quadraticCurveTo(x + 7, y - 26, x, y - 18);
    ctx.fill();
  } else if (prop === 'phone_glow') {
    // Minimalist glowing smartphone casting a cool-warm distraction beam
    ctx.save();
    const beamGrad = ctx.createLinearGradient(x, y - 8, x, y - 54);
    beamGrad.addColorStop(0, hexToRgba(accentHex, 0.28 * shimmer));
    beamGrad.addColorStop(1, 'rgba(244, 237, 224, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 8);
    ctx.lineTo(x - 28, y - 54);
    ctx.lineTo(x + 28, y - 54);
    ctx.lineTo(x + 10, y - 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.beginPath();
    ctx.roundRect(x - 11, y - 10, 22, 14, 3);
    ctx.fill();
    ctx.fillStyle = hexToRgba(accentHex, 0.55);
    ctx.fillRect(x - 8, y - 7, 16, 8);
    ctx.restore();
  } else if (prop === 'bridge_path') {
    // Minimalist arched stone bridge symbol
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.88)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 36, y + 12);
    ctx.quadraticCurveTo(x, y - 16, x + 36, y + 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 30, y + 14);
    ctx.quadraticCurveTo(x, y - 4, x + 30, y + 14);
    ctx.stroke();
    ctx.strokeStyle = hexToRgba(accentHex, 0.45);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 26, y + 20);
    ctx.lineTo(x + 26, y + 20);
    ctx.stroke();
  } else {
    // Classic 3D sketched ceramic bowl (bowl_whole / bowl_gold)
    ctx.fillStyle = fillBg;
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
    ctx.lineWidth = 1.85;

    ctx.beginPath();
    ctx.moveTo(x - 30, y - 6);
    ctx.bezierCurveTo(x - 28, y + 25, x + 28, y + 25, x + 30, y - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm ceramic curve shading inside bowl body
    ctx.fillStyle = hexToRgba(accentHex, 0.22);
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 30, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = `rgba(${strokeRgb}, 0.36)`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(x, y - 6, 23, 4.8, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Left curve cross-hatch shading
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.28)`;
    ctx.lineWidth = 0.95;
    for (let h = 0; h < 5; h++) {
      ctx.beginPath();
      ctx.moveTo(x - 26 + h * 1.5, y + 1 + h * 3);
      ctx.lineTo(x - 18 + h * 1.5, y + 3 + h * 3);
      ctx.stroke();
    }

    // Foot ring at base
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.85)`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y + 17.5, 11, 2.8, 0, 0, Math.PI);
    ctx.stroke();

    if (prop === 'bowl_gold') {
      const reveal = Math.max(0.35, arcEase);
      ctx.shadowColor = accentHex;
      ctx.shadowBlur = 10 * shimmer;
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 1);
      ctx.lineTo(lerp(x - 14, x - 3, reveal), lerp(y - 1, y + 9, reveal));
      if (reveal > 0.45) {
        const sub = (reveal - 0.45) / 0.55;
        ctx.lineTo(lerp(x - 3, x + 12, sub), lerp(y + 9, y + 16, sub));
      }
      ctx.moveTo(x + 13, y);
      ctx.lineTo(lerp(x + 13, x - 1, reveal), lerp(y, y + 11, reveal));
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}

function drawDynamicSettingBackdrop(
  ctx: CanvasRenderingContext2D,
  setting: SceneSetting,
  mood: SceneMood,
  accentHex: string,
  width: number,
  height: number,
  groundY: number,
  scaleFactor: number,
  timeSec: number,
) {
  ctx.save();
  const pulse = 1 + 0.06 * Math.sin(timeSec * 1.4);

  // Subtle atmospheric upper tint unique to each setting so thumbnails read distinctly at a glance
  if (setting === 'city_dusk') {
    const duskGrad = ctx.createLinearGradient(0, height * 0.2, 0, groundY);
    duskGrad.addColorStop(0, 'rgba(30, 41, 59, 0.14)');
    duskGrad.addColorStop(0.65, hexToRgba(accentHex, 0.11));
    duskGrad.addColorStop(1, 'rgba(24, 24, 27, 0.06)');
    ctx.fillStyle = duskGrad;
    ctx.fillRect(0, height * 0.2, width, groundY - height * 0.2);
  } else if (setting === 'quiet_water') {
    const lakeTint = ctx.createLinearGradient(0, height * 0.34, 0, height);
    lakeTint.addColorStop(0, 'rgba(51, 65, 85, 0.03)');
    lakeTint.addColorStop(0.55, 'rgba(51, 65, 85, 0.15)');
    lakeTint.addColorStop(1, 'rgba(30, 41, 59, 0.22)');
    ctx.fillStyle = lakeTint;
    ctx.fillRect(0, height * 0.34, width, height - height * 0.34);
  } else if (setting === 'misty_forest') {
    const mistGrad = ctx.createLinearGradient(0, height * 0.25, 0, groundY);
    mistGrad.addColorStop(0, 'rgba(45, 74, 62, 0.11)');
    mistGrad.addColorStop(1, 'rgba(244, 237, 224, 0.02)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(0, height * 0.25, width, groundY - height * 0.25);
  } else if (setting === 'tea_room') {
    const warmWash = ctx.createLinearGradient(0, height * 0.3, 0, groundY);
    warmWash.addColorStop(0, hexToRgba(accentHex, 0.12));
    warmWash.addColorStop(1, 'rgba(180, 120, 60, 0.07)');
    ctx.fillStyle = warmWash;
    ctx.fillRect(0, height * 0.3, width, groundY - height * 0.3);
  } else if (setting === 'mountain_path') {
    const dawnGrad = ctx.createLinearGradient(0, height * 0.28, 0, groundY);
    dawnGrad.addColorStop(0, hexToRgba(accentHex, 0.16));
    dawnGrad.addColorStop(1, 'rgba(244, 237, 224, 0)');
    ctx.fillStyle = dawnGrad;
    ctx.fillRect(0, height * 0.28, width, groundY - height * 0.28);
  }

  if (mood === 'luminous') {
    const shaft = ctx.createLinearGradient(width * 0.72, 0, width * 0.48, groundY);
    shaft.addColorStop(0, hexToRgba(accentHex, 0.22 * pulse));
    shaft.addColorStop(1, 'rgba(244, 237, 224, 0)');
    ctx.fillStyle = shaft;
    ctx.beginPath();
    ctx.moveTo(width * 0.5, 0);
    ctx.lineTo(width * 0.9, 0);
    ctx.lineTo(width * 0.68, groundY);
    ctx.lineTo(width * 0.28, groundY);
    ctx.closePath();
    ctx.fill();
  } else if (mood === 'tense') {
    const shade = ctx.createRadialGradient(
      width * 0.5,
      height * 0.62,
      40 * scaleFactor,
      width * 0.5,
      height * 0.62,
      width * 0.62,
    );
    shade.addColorStop(0, 'rgba(24, 24, 27, 0)');
    shade.addColorStop(1, 'rgba(24, 24, 27, 0.12)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, height);
  }

  if (setting === 'minimal_paper') {
    // Editorial archival frame + warm sunlit focal circle behind character
    drawWatercolorGlow(
      ctx,
      width * 0.5,
      groundY - 125 * scaleFactor,
      190 * scaleFactor * pulse,
      hexToRgba(accentHex, 0.22),
    );
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.16)';
    ctx.lineWidth = 1.4 * scaleFactor;
    const padX = width * 0.1;
    const padTop = height * 0.36;
    ctx.strokeRect(padX, padTop, width - padX * 2, groundY - padTop + 18 * scaleFactor);
    // Delicate sun-arc inside frame
    ctx.strokeStyle = hexToRgba(accentHex, 0.42);
    ctx.lineWidth = 1.8 * scaleFactor;
    ctx.beginPath();
    ctx.arc(width * 0.5, groundY - 120 * scaleFactor, 96 * scaleFactor, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  } else if (setting === 'tea_room') {
    // Shoji lattice screens left & right + hanging paper lantern + warm tatami room
    const screenTop = height * 0.35;
    const screenH = groundY - screenTop;
    const panelW = width * 0.22;

    for (const startX of [width * 0.06, width - width * 0.06 - panelW]) {
      ctx.fillStyle = 'rgba(255, 251, 242, 0.48)';
      ctx.fillRect(startX, screenTop, panelW, screenH);
      ctx.strokeStyle = 'rgba(28, 25, 23, 0.34)';
      ctx.lineWidth = 2.0 * scaleFactor;
      ctx.strokeRect(startX, screenTop, panelW, screenH);

      // Shoji wood lattice grid
      ctx.lineWidth = 1.1 * scaleFactor;
      ctx.strokeStyle = 'rgba(28, 25, 23, 0.22)';
      const cols = 3;
      const rows = 5;
      for (let c = 1; c < cols; c++) {
        const x = startX + (panelW * c) / cols;
        ctx.beginPath();
        ctx.moveTo(x, screenTop);
        ctx.lineTo(x, screenTop + screenH);
        ctx.stroke();
      }
      for (let r = 1; r < rows; r++) {
        const y = screenTop + (screenH * r) / rows;
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(startX + panelW, y);
        ctx.stroke();
      }
    }

    // Hanging warm paper lantern
    const lanX = width * 0.5;
    const lanY = height * 0.43;
    drawWatercolorGlow(ctx, lanX, lanY, 130 * scaleFactor * pulse, hexToRgba(accentHex, 0.28));
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.45)';
    ctx.lineWidth = 1.6 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(lanX, height * 0.3);
    ctx.lineTo(lanX, lanY - 22 * scaleFactor);
    ctx.stroke();
    ctx.fillStyle = hexToRgba(accentHex, 0.32);
    ctx.beginPath();
    ctx.ellipse(lanX, lanY, 24 * scaleFactor, 30 * scaleFactor, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.5)';
    ctx.lineWidth = 1.8 * scaleFactor;
    ctx.stroke();

    // Crisp tatami mat border
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.58)';
    ctx.lineWidth = 2.6 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(width * 0.06, groundY + 6 * scaleFactor);
    ctx.lineTo(width * 0.94, groundY + 6 * scaleFactor);
    ctx.stroke();
  } else if (setting === 'city_dusk') {
    // Bold urban skyline silhouettes + warm lit apartment windows + vintage curved streetlamp
    drawWatercolorGlow(ctx, width * 0.76, height * 0.47, 140 * scaleFactor * pulse, hexToRgba(accentHex, 0.28));
    const buildings: Array<[number, number, number, number]> = [
      [0.04, 0.13, 185, 4],
      [0.18, 0.11, 255, 5],
      [0.3, 0.12, 160, 3],
      [0.58, 0.11, 220, 4],
      [0.7, 0.12, 175, 3],
      [0.83, 0.13, 240, 5],
    ];
    for (const [xR, wR, hPx, floors] of buildings) {
      const bx = width * xR;
      const bw = width * wR;
      const bh = hPx * scaleFactor;
      const by = groundY - bh;
      ctx.fillStyle = 'rgba(28, 25, 23, 0.16)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = 'rgba(28, 25, 23, 0.42)';
      ctx.lineWidth = 1.6 * scaleFactor;
      ctx.strokeRect(bx, by, bw, bh);

      // Warm lit city windows
      ctx.fillStyle = hexToRgba(accentHex, 0.48);
      const winW = bw * 0.22;
      const winH = 11 * scaleFactor;
      for (let f = 0; f < floors; f++) {
        for (let c = 0; c < 2; c++) {
          if ((f + c + Math.round(xR * 10)) % 3 === 0) continue;
          const wx = bx + bw * (c === 0 ? 0.2 : 0.58);
          const wy = by + (18 + f * 30) * scaleFactor;
          if (wy + winH < groundY - 14 * scaleFactor) {
            ctx.fillRect(wx, wy, winW, winH);
          }
        }
      }
    }

    // Iconic curved streetlamp with warm glowing cone
    const lx = width * 0.78;
    const lampTopY = groundY - 250 * scaleFactor;
    const lampHeadX = lx - 26 * scaleFactor;
    const cone = ctx.createLinearGradient(lampHeadX, lampTopY, lampHeadX, groundY);
    cone.addColorStop(0, hexToRgba(accentHex, 0.28 * pulse));
    cone.addColorStop(1, 'rgba(244, 237, 224, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lampHeadX - 6 * scaleFactor, lampTopY);
    ctx.lineTo(lampHeadX + 6 * scaleFactor, lampTopY);
    ctx.lineTo(lampHeadX + 74 * scaleFactor, groundY);
    ctx.lineTo(lampHeadX - 74 * scaleFactor, groundY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(24, 24, 27, 0.72)';
    ctx.lineWidth = 2.6 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(lx, groundY + 4 * scaleFactor);
    ctx.lineTo(lx, lampTopY + 12 * scaleFactor);
    ctx.quadraticCurveTo(lx, lampTopY - 8 * scaleFactor, lampHeadX, lampTopY);
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(lampHeadX, lampTopY + 4 * scaleFactor, 6.5 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();
  } else if (setting === 'quiet_water') {
    // Serene moonlit / sunlit lake horizon, dark water band, shimmering reflection ripples & reeds
    const waterY = groundY - 36 * scaleFactor;
    const moonY = waterY - 125 * scaleFactor;
    drawWatercolorGlow(ctx, width * 0.5, moonY, 130 * scaleFactor * pulse, hexToRgba(accentHex, 0.28));
    ctx.fillStyle = hexToRgba(accentHex, 0.34);
    ctx.beginPath();
    ctx.arc(width * 0.5, moonY, 38 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.38)';
    ctx.lineWidth = 1.6 * scaleFactor;
    ctx.stroke();

    // Crisp lake horizon line
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.45)';
    ctx.lineWidth = 2.0 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(width * 0.04, waterY);
    ctx.lineTo(width * 0.96, waterY);
    ctx.stroke();

    // Golden reflection ripples across water
    for (let r = 0; r < 8; r++) {
      const ry = waterY + (14 + r * 14) * scaleFactor;
      const span = (115 - r * 10) * scaleFactor;
      const drift = Math.sin(timeSec * 1.15 + r * 0.9) * 9 * scaleFactor;
      ctx.strokeStyle = r % 2 === 0 ? hexToRgba(accentHex, 0.52 - r * 0.045) : `rgba(24, 24, 27, ${0.32 - r * 0.028})`;
      ctx.lineWidth = (2.1 - r * 0.12) * scaleFactor;
      ctx.beginPath();
      ctx.moveTo(width * 0.5 - span + drift, ry);
      ctx.lineTo(width * 0.5 + span + drift, ry);
      ctx.stroke();
    }

    // Minimalist shoreline reeds on left & right
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.48)';
    ctx.lineWidth = 1.8 * scaleFactor;
    for (const [rx, lean, h] of [
      [0.11, 10, 78],
      [0.14, -6, 62],
      [0.86, -12, 74],
      [0.9, 8, 56],
    ]) {
      ctx.beginPath();
      ctx.moveTo(width * rx, waterY + 26 * scaleFactor);
      ctx.quadraticCurveTo(
        width * rx + lean * 0.5 * scaleFactor,
        waterY - h * 0.5 * scaleFactor,
        width * rx + lean * scaleFactor,
        waterY - h * scaleFactor,
      );
      ctx.stroke();
    }
  } else if (setting === 'mountain_path') {
    // Radiant rising sun + 2 dramatic layered watercolor mountain ranges + sweeping winding path
    const sunX = width * 0.5;
    const sunY = height * 0.45;
    drawWatercolorGlow(ctx, sunX, sunY, 175 * scaleFactor * pulse, hexToRgba(accentHex, 0.3));
    ctx.fillStyle = hexToRgba(accentHex, 0.35);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52 * scaleFactor, 0, Math.PI * 2);
    ctx.fill();

    // Far peak range
    ctx.fillStyle = 'rgba(28, 25, 23, 0.1)';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(width * 0.16, groundY - 220 * scaleFactor);
    ctx.lineTo(width * 0.36, groundY - 120 * scaleFactor);
    ctx.lineTo(width * 0.64, groundY - 245 * scaleFactor);
    ctx.lineTo(width * 0.85, groundY - 135 * scaleFactor);
    ctx.lineTo(width, groundY - 170 * scaleFactor);
    ctx.lineTo(width, groundY);
    ctx.closePath();
    ctx.fill();

    // Foreground sweeping ink mountain ridge
    ctx.fillStyle = 'rgba(28, 25, 23, 0.18)';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.quadraticCurveTo(width * 0.22, groundY - 185 * scaleFactor, width * 0.46, groundY - 72 * scaleFactor);
    ctx.quadraticCurveTo(width * 0.76, groundY - 175 * scaleFactor, width, groundY - 52 * scaleFactor);
    ctx.lineTo(width, groundY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(24, 24, 27, 0.48)';
    ctx.lineWidth = 2.0 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(0, groundY - 4 * scaleFactor);
    ctx.quadraticCurveTo(width * 0.22, groundY - 185 * scaleFactor, width * 0.46, groundY - 72 * scaleFactor);
    ctx.quadraticCurveTo(width * 0.76, groundY - 175 * scaleFactor, width, groundY - 52 * scaleFactor);
    ctx.stroke();

    // Winding foreground trail
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.42)';
    ctx.lineWidth = 2.2 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(width * 0.12, groundY + 26 * scaleFactor);
    ctx.quadraticCurveTo(width * 0.48, groundY - 8 * scaleFactor, width * 0.88, groundY + 14 * scaleFactor);
    ctx.stroke();
  } else if (setting === 'misty_forest') {
    // Rich ink pine & birch silhouettes + glowing sunbeam + floating horizontal mist bands
    drawWatercolorGlow(ctx, width * 0.5, height * 0.5, 175 * scaleFactor * pulse, hexToRgba(accentHex, 0.24));
    const pines: Array<[number, number, number]> = [
      [0.1, 275, 42],
      [0.21, 215, 34],
      [0.31, 155, 26],
      [0.7, 165, 26],
      [0.8, 225, 36],
      [0.91, 285, 44],
    ];
    for (const [txR, th, spread] of pines) {
      const tx = width * txR;
      const topY = groundY - th * scaleFactor;
      const sp = spread * scaleFactor;

      // Pine canopy tiers
      ctx.fillStyle = 'rgba(28, 38, 34, 0.2)';
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.48)';
      ctx.lineWidth = 1.6 * scaleFactor;
      for (let tier = 0; tier < 3; tier++) {
        const ty = topY + tier * 42 * scaleFactor;
        const tw = sp * (0.65 + tier * 0.28);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - tw, ty + 54 * scaleFactor);
        ctx.lineTo(tx + tw, ty + 54 * scaleFactor);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Trunk
      ctx.lineWidth = 3.0 * scaleFactor;
      ctx.beginPath();
      ctx.moveTo(tx, groundY);
      ctx.lineTo(tx, topY + 30 * scaleFactor);
      ctx.stroke();
    }

    // Drifting translucent mist ribbons
    for (let m = 0; m < 3; m++) {
      const my = groundY - (36 + m * 46) * scaleFactor;
      const drift = Math.sin(timeSec * 0.7 + m * 1.4) * 14 * scaleFactor;
      ctx.fillStyle = 'rgba(248, 244, 236, 0.45)';
      ctx.beginPath();
      ctx.ellipse(width * 0.5 + drift, my, width * 0.46, 13 * scaleFactor, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (setting === 'arch_study') {
    // Grand double-lined classical stone archway with sunlit depth & pillar fluting
    const archW = width * 0.68;
    const archLeft = (width - archW) / 2;
    const archTop = height * 0.34;
    const archR = archW / 2;

    // Warm sunlit glow inside archway
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(archLeft, groundY + 6 * scaleFactor);
    ctx.lineTo(archLeft, archTop + archR);
    ctx.arc(width * 0.5, archTop + archR, archR, Math.PI, 0, false);
    ctx.lineTo(archLeft + archW, groundY + 6 * scaleFactor);
    ctx.closePath();
    ctx.fillStyle = hexToRgba(accentHex, 0.14);
    ctx.fill();
    ctx.restore();

    drawWatercolorGlow(ctx, width * 0.5, archTop + archR * 0.72, 170 * scaleFactor * pulse, hexToRgba(accentHex, 0.25));

    // Outer & inner architectural arch lines
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.56)';
    ctx.lineWidth = 2.6 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(archLeft, groundY + 6 * scaleFactor);
    ctx.lineTo(archLeft, archTop + archR);
    ctx.arc(width * 0.5, archTop + archR, archR, Math.PI, 0, false);
    ctx.lineTo(archLeft + archW, groundY + 6 * scaleFactor);
    ctx.stroke();

    const inset = 14 * scaleFactor;
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.28)';
    ctx.lineWidth = 1.4 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(archLeft + inset, groundY + 6 * scaleFactor);
    ctx.lineTo(archLeft + inset, archTop + archR);
    ctx.arc(width * 0.5, archTop + archR, archR - inset, Math.PI, 0, false);
    ctx.lineTo(archLeft + archW - inset, groundY + 6 * scaleFactor);
    ctx.stroke();

    // Keystone & pillar capitals
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.42)';
    ctx.lineWidth = 2.0 * scaleFactor;
    ctx.beginPath();
    ctx.moveTo(archLeft - 10 * scaleFactor, archTop + archR);
    ctx.lineTo(archLeft + inset + 8 * scaleFactor, archTop + archR);
    ctx.moveTo(archLeft + archW - inset - 8 * scaleFactor, archTop + archR);
    ctx.lineTo(archLeft + archW + 10 * scaleFactor, archTop + archR);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCompanionFigure(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  facingLeft: boolean,
  seated: boolean,
  timeSec: number,
  accentHex: string,
) {
  ctx.save();
  const dir = facingLeft ? -1 : 1;
  const breath = Math.sin(timeSec * 1.8 + 1.2) * 1.4;
  const strokeRgb = '24, 24, 27';

  if (seated) {
    // Peaceful seated minimalist companion across from the main character
    const hipY = groundY - 26;
    const shoulderY = hipY - 58 + breath;
    const headY = shoulderY - 24;

    drawInkLimb(ctx, cx, shoulderY, cx, hipY, dir * 2, strokeRgb, 2.3);
    // Seated knees
    drawInkLimb(ctx, cx, hipY, cx + dir * 24, hipY + 4, -2, strokeRgb, 2.2);
    drawInkLimb(ctx, cx + dir * 24, hipY + 4, cx + dir * 20, groundY, 2, strokeRgb, 2.2);
    drawInkLimb(ctx, cx, hipY, cx - dir * 18, hipY + 8, 2, strokeRgb, 2.0);
    // Arms resting calmly
    drawInkLimb(ctx, cx, shoulderY + 6, cx + dir * 18, shoulderY + 34, dir * 4, strokeRgb, 2.1);
    drawInkLimb(ctx, cx, shoulderY + 6, cx - dir * 10, shoulderY + 36, -dir * 3, strokeRgb, 2.0);

    // Head with serene closed eyes
    ctx.fillStyle = '#F4EDE0';
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.92)`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, headY, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gentle expression
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.85)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx + dir * 4, headY - 1, 3.2, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + dir * 5, headY + 6, 4.5, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else {
    // Quiet standing companion in silhouette harmony
    const hipY = groundY - 58;
    const shoulderY = hipY - 62 + breath;
    const headY = shoulderY - 24;

    drawInkLimb(ctx, cx, shoulderY, cx, hipY, dir * 1.5, strokeRgb, 2.2);
    drawInkLimb(ctx, cx, hipY, cx - 8, groundY, 2, strokeRgb, 2.2);
    drawInkLimb(ctx, cx, hipY, cx + 10, groundY, -2, strokeRgb, 2.2);
    drawInkLimb(ctx, cx, shoulderY + 6, cx + dir * 20, shoulderY + 38, dir * 3, strokeRgb, 2.0);
    drawInkLimb(ctx, cx, shoulderY + 6, cx - dir * 8, shoulderY + 42, -dir * 2, strokeRgb, 2.0);

    ctx.fillStyle = '#F4EDE0';
    ctx.strokeStyle = `rgba(${strokeRgb}, 0.9)`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, headY, 18.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Subtle shared warmth halo between the two figures
  drawWatercolorGlow(ctx, cx + dir * 32, groundY - 60, 44, hexToRgba(accentHex, 0.14));
  ctx.restore();
}

/**
 * Style 2: Kara Tahta & Altın Tebeşir (Chalk Noir)
 */
function drawChalkNoirScene(
  ctx: CanvasRenderingContext2D,
  options: {
    pose: string;
    prop: string;
    sceneId: number;
    accentHex: string;
    accentSoft: string;
    sceneProgress: number;
  },
  width: number,
  height: number,
  groundY: number,
  scaleFactor: number,
  rand: () => number,
  timeSec: number,
) {
  const centerX = width / 2;
  const beamPulse = 0.85 + 0.15 * Math.sin(timeSec * 1.4);

  ctx.save();
  const beamGrad = ctx.createLinearGradient(width * 0.78, height * 0.08, centerX - 80 * scaleFactor, groundY);
  beamGrad.addColorStop(0, hexToRgba(options.accentHex, 0.28 * beamPulse));
  beamGrad.addColorStop(0.6, hexToRgba(options.accentHex, 0.12 * beamPulse));
  beamGrad.addColorStop(1, 'rgba(20, 19, 18, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(width * 0.62, 0);
  ctx.lineTo(width * 0.96, 0);
  ctx.lineTo(centerX + 180 * scaleFactor, groundY + 40 * scaleFactor);
  ctx.lineTo(centerX - 180 * scaleFactor, groundY + 40 * scaleFactor);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  const stageScale = scaleFactor * 1.46;
  ctx.translate(centerX, groundY);
  ctx.scale(stageScale, stageScale);
  ctx.translate(-centerX, -groundY);

  ctx.strokeStyle = hexToRgba(options.accentHex, 0.34 * beamPulse);
  ctx.lineWidth = 1.3;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.arc(centerX, groundY - 140, 118 + Math.sin(timeSec * 1.2) * 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  drawWatercolorGlow(ctx, centerX, groundY - 135, 165 * beamPulse, options.accentSoft);

  const handCoords = drawSceneOneCharacter(
    ctx,
    options.pose,
    options.prop,
    centerX,
    groundY,
    rand,
    timeSec,
    '246, 241, 230',
    '#151413',
    options.sceneProgress,
    options.accentHex,
    '#1B1A18',
  );

  if (!handCoords.propHandledInline) {
    drawSymbolicProp(
      ctx,
      options.prop,
      handCoords.handX,
      handCoords.handY,
      options.accentHex,
      rand,
      timeSec,
      '246, 241, 230',
      '#151413',
      options.sceneProgress,
    );
  }

  ctx.restore();
}

/**
 * Style 3: Felsefi Gravür & Baskı (Linocut Woodcut Arch + Enlarged Brushed Figure)
 */
function drawLinoWoodcutScene(
  ctx: CanvasRenderingContext2D,
  options: {
    pose: string;
    prop: string;
    sceneId: number;
    accentHex: string;
    accentSoft: string;
    sceneProgress: number;
  },
  width: number,
  height: number,
  groundY: number,
  scaleFactor: number,
  rand: () => number,
  timeSec: number,
) {
  const centerX = width / 2;

  ctx.save();
  if (scaleFactor !== 1) {
    ctx.translate(centerX, groundY);
    ctx.scale(scaleFactor, scaleFactor);
    ctx.translate(-centerX, -groundY);
  }

  const archCenterY = groundY - 335;
  const archW = 248;
  const archTop = groundY - 600;
  const archBottom = groundY + 14;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(centerX - archW, archBottom);
  ctx.lineTo(centerX - archW, archCenterY);
  ctx.arc(centerX, archCenterY, archW, Math.PI, 0, false);
  ctx.lineTo(centerX + archW, archBottom);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = 'rgba(235, 224, 200, 0.48)';
  ctx.fillRect(centerX - archW, archTop, archW * 2, archBottom - archTop);

  const sunY = archCenterY - 20;
  const rot = timeSec * 0.08;
  ctx.strokeStyle = 'rgba(28, 25, 23, 0.2)';
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + rot;
    ctx.beginPath();
    ctx.moveTo(centerX + Math.cos(a) * 66, sunY + Math.sin(a) * 66);
    ctx.lineTo(centerX + Math.cos(a) * 300, sunY + Math.sin(a) * 300);
    ctx.stroke();
  }

  ctx.fillStyle = hexToRgba(options.accentHex, 0.78);
  ctx.beginPath();
  ctx.arc(centerX, sunY, 62 + Math.sin(timeSec * 1.4) * 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.36)';
  ctx.lineWidth = 1.5;
  for (let y = groundY - 36; y < archBottom; y += 8) {
    ctx.beginPath();
    ctx.moveTo(centerX - archW, y);
    ctx.lineTo(centerX + archW, y + (rand() - 0.5) * 1.5);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(centerX - archW, archBottom);
  ctx.lineTo(centerX - archW, archCenterY);
  ctx.arc(centerX, archCenterY, archW, Math.PI, 0, false);
  ctx.lineTo(centerX + archW, archBottom);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.34)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(centerX - archW - 10, archBottom + 10);
  ctx.lineTo(centerX - archW - 10, archCenterY);
  ctx.arc(centerX, archCenterY, archW + 10, Math.PI, 0, false);
  ctx.lineTo(centerX + archW + 10, archBottom + 10);
  ctx.closePath();
  ctx.stroke();

  ctx.save();
  ctx.translate(centerX, groundY);
  ctx.scale(1.42, 1.42);
  ctx.translate(-centerX, -groundY);

  const handCoords = drawSceneOneCharacter(
    ctx,
    options.pose,
    options.prop,
    centerX,
    groundY,
    rand,
    timeSec,
    '24, 24, 27',
    '#18181B',
    options.sceneProgress,
    options.accentHex,
    '#F4EDE0',
  );

  if (!handCoords.propHandledInline) {
    drawSymbolicProp(
      ctx,
      options.prop,
      handCoords.handX,
      handCoords.handY,
      options.accentHex,
      rand,
      timeSec,
      '24, 24, 27',
      '#F4EDE0',
      options.sceneProgress,
    );
  }
  ctx.restore();
  ctx.restore();
}

/**
 * Style 4: Yalnız Yolcu & Ufuk (Cinematic Horizon)
 */
function drawCinematicHorizonScene(
  ctx: CanvasRenderingContext2D,
  options: {
    pose: string;
    prop: string;
    sceneId: number;
    accentHex: string;
    accentSoft: string;
    sceneProgress: number;
  },
  width: number,
  height: number,
  groundY: number,
  scaleFactor: number,
  rand: () => number,
  timeSec: number,
) {
  const centerX = width / 2;

  ctx.save();
  if (scaleFactor !== 1) {
    ctx.translate(centerX, groundY);
    ctx.scale(scaleFactor, scaleFactor);
    ctx.translate(-centerX, -groundY);
  }

  const horizonY = groundY - 195;
  const sunY = horizonY - 165 + Math.sin(timeSec * 0.7) * 5;

  drawWatercolorGlow(ctx, centerX, sunY, 260, options.accentSoft);

  ctx.fillStyle = hexToRgba(options.accentHex, 0.84);
  ctx.beginPath();
  ctx.arc(centerX, sunY, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(41, 37, 36, 0.14)';
  ctx.beginPath();
  ctx.moveTo(centerX - 380, horizonY);
  ctx.lineTo(centerX - 240, horizonY - 135);
  ctx.lineTo(centerX - 110, horizonY - 58);
  ctx.lineTo(centerX + 45, horizonY - 165);
  ctx.lineTo(centerX + 210, horizonY - 72);
  ctx.lineTo(centerX + 380, horizonY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(28, 25, 23, 0.24)';
  ctx.beginPath();
  ctx.moveTo(centerX - 380, horizonY);
  ctx.lineTo(centerX - 190, horizonY - 78);
  ctx.lineTo(centerX - 35, horizonY - 26);
  ctx.lineTo(centerX + 135, horizonY - 92);
  ctx.lineTo(centerX + 380, horizonY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = hexToRgba(options.accentHex, 0.5);
  ctx.lineWidth = 2.2;
  for (let w = 0; w < 9; w++) {
    const wy = horizonY + 14 + w * 14;
    const halfW = Math.max(12, 72 - w * 6 + Math.sin(timeSec * 2 + w) * 6);
    ctx.beginPath();
    ctx.moveTo(centerX - halfW, wy);
    ctx.lineTo(centerX + halfW, wy);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.65)';
  ctx.lineWidth = 1.8;
  for (let b = 0; b < 3; b++) {
    const bx = centerX - 120 + b * 55 + Math.sin(timeSec * 0.9 + b) * 14;
    const by = sunY - 55 + b * 22 + Math.cos(timeSec * 1.4 + b) * 5;
    const flap = Math.sin(timeSec * 5 + b * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 10, by - flap);
    ctx.quadraticCurveTo(bx - 4, by - 6, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 6, bx + 10, by - flap);
    ctx.stroke();
  }

  ctx.fillStyle = '#1C1917';
  ctx.beginPath();
  ctx.moveTo(centerX - 380, groundY + 40);
  ctx.lineTo(centerX - 380, groundY - 24);
  ctx.lineTo(centerX + 70, groundY - 14);
  ctx.lineTo(centerX + 140, groundY + 40);
  ctx.closePath();
  ctx.fill();

  const figX = centerX - 18;
  const figFootY = groundY - 16;
  ctx.save();
  ctx.translate(figX, figFootY);
  ctx.scale(0.98, 0.98);
  const handCoords = drawSceneOneCharacter(
    ctx,
    options.pose,
    options.prop,
    0,
    0,
    rand,
    timeSec,
    '24, 24, 27',
    '#18181B',
    options.sceneProgress,
    options.accentHex,
    '#F4EDE0',
  );
  if (!handCoords.propHandledInline) {
    drawSymbolicProp(
      ctx,
      options.prop,
      handCoords.handX,
      handCoords.handY,
      options.accentHex,
      rand,
      timeSec,
      '24, 24, 27',
      '#F4EDE0',
      options.sceneProgress,
    );
  }
  ctx.restore();

  ctx.restore();
}

/**
 * Style 5: Kutsal Geometri & Eskiz (Celestial Geometry)
 */
function drawCelestialGeometryScene(
  ctx: CanvasRenderingContext2D,
  options: {
    pose: string;
    prop: string;
    sceneId: number;
    accentHex: string;
    accentSoft: string;
    sceneProgress: number;
  },
  width: number,
  height: number,
  groundY: number,
  scaleFactor: number,
  rand: () => number,
  timeSec: number,
) {
  const centerX = width / 2;

  ctx.save();
  if (scaleFactor !== 1) {
    ctx.translate(centerX, groundY);
    ctx.scale(scaleFactor, scaleFactor);
    ctx.translate(-centerX, -groundY);
  }

  const orbY = groundY - 260;
  drawWatercolorGlow(ctx, centerX, orbY, 240, options.accentSoft);

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.1)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(centerX, orbY - 260);
  ctx.lineTo(centerX, groundY + 25);
  ctx.moveTo(centerX - 260, orbY);
  ctx.lineTo(centerX + 260, orbY);
  ctx.stroke();

  const ringRadii = [148, 198, 248];
  ringRadii.forEach((r, idx) => {
    ctx.save();
    ctx.translate(centerX, orbY);
    ctx.rotate(timeSec * (idx % 2 === 0 ? 0.14 : -0.1) + idx * 0.6);
    ctx.strokeStyle =
      idx === 1 ? hexToRgba(options.accentHex, 0.72) : 'rgba(24, 24, 27, 0.32)';
    ctx.lineWidth = idx === 1 ? 2.2 : 1.4;
    if (idx === 2) ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = idx === 1 ? options.accentHex : '#18181B';
    ctx.beginPath();
    ctx.arc(r, 0, idx === 1 ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  ctx.strokeStyle = hexToRgba(options.accentHex, 0.45);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(centerX, orbY - 230);
  ctx.lineTo(centerX + 185, groundY - 6);
  ctx.lineTo(centerX - 185, groundY - 6);
  ctx.closePath();
  ctx.stroke();

  ctx.save();
  ctx.translate(centerX, groundY);
  ctx.scale(1.42, 1.42);
  ctx.translate(-centerX, -groundY);

  const handCoords = drawSceneOneCharacter(
    ctx,
    options.pose,
    options.prop,
    centerX,
    groundY,
    rand,
    timeSec,
    '24, 24, 27',
    '#18181B',
    options.sceneProgress,
    options.accentHex,
    '#F4EDE0',
  );
  if (!handCoords.propHandledInline) {
    drawSymbolicProp(
      ctx,
      options.prop,
      handCoords.handX,
      handCoords.handY,
      options.accentHex,
      rand,
      timeSec,
      '24, 24, 27',
      '#F4EDE0',
      options.sceneProgress,
    );
  }
  ctx.restore();
  ctx.restore();
}

/**
 * Style 6: Pencere Işığı & Yağmur (Window Rain)
 */
function drawWindowRainScene(
  ctx: CanvasRenderingContext2D,
  options: {
    pose: string;
    prop: string;
    sceneId: number;
    accentHex: string;
    accentSoft: string;
    sceneProgress: number;
  },
  width: number,
  height: number,
  groundY: number,
  scaleFactor: number,
  rand: () => number,
  timeSec: number,
) {
  const centerX = width / 2;

  ctx.save();
  if (scaleFactor !== 1) {
    ctx.translate(centerX, groundY);
    ctx.scale(scaleFactor, scaleFactor);
    ctx.translate(-centerX, -groundY);
  }

  const winX = centerX + 135;
  const winW = 185;
  const winTop = groundY - 540;
  const winH = 285;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(winX - winW / 2, winTop, winW, winH, [92, 92, 6, 6]);
  ctx.clip();

  const skyGrad = ctx.createLinearGradient(0, winTop, 0, winTop + winH);
  skyGrad.addColorStop(0, 'rgba(41, 37, 36, 0.16)');
  skyGrad.addColorStop(1, hexToRgba(options.accentHex, 0.2));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(winX - winW / 2, winTop, winW, winH);

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.3)';
  ctx.lineWidth = 1.4;
  for (let r = 0; r < 24; r++) {
    const rx = winX - winW / 2 + ((r * 37) % winW);
    const ry = winTop + (((r * 53 + timeSec * 185) % (winH + 35)) - 18);
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 6, ry + 20);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(24, 24, 27, 0.88)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(winX - winW / 2, winTop, winW, winH, [92, 92, 6, 6]);
  ctx.stroke();

  sketchLine(ctx, winX, winTop + 6, winX, winTop + winH, rand, false, '24, 24, 27', 1.8);
  sketchLine(ctx, winX - winW / 2, winTop + 135, winX + winW / 2, winTop + 135, rand, false, '24, 24, 27', 1.8);

  const beamAlpha = 0.24 + 0.05 * Math.sin(timeSec * 1.4);
  const beamGrad = ctx.createLinearGradient(winX, winTop + 80, centerX - 200, groundY + 10);
  beamGrad.addColorStop(0, hexToRgba(options.accentHex, beamAlpha));
  beamGrad.addColorStop(1, 'rgba(245, 239, 226, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(winX - winW / 2, winTop + 95);
  ctx.lineTo(winX + winW / 2, winTop + winH);
  ctx.lineTo(centerX - 80, groundY + 20);
  ctx.lineTo(centerX - 290, groundY + 20);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(centerX - 88, groundY);
  ctx.scale(1.4, 1.4);
  ctx.translate(-(centerX - 88), -groundY);

  const handCoords = drawSceneOneCharacter(
    ctx,
    options.pose,
    options.prop,
    centerX - 88,
    groundY,
    rand,
    timeSec,
    '24, 24, 27',
    '#18181B',
    options.sceneProgress,
    options.accentHex,
    '#F4EDE0',
  );
  if (!handCoords.propHandledInline) {
    drawSymbolicProp(
      ctx,
      options.prop,
      handCoords.handX,
      handCoords.handY,
      options.accentHex,
      rand,
      timeSec,
      '24, 24, 27',
      '#F4EDE0',
      options.sceneProgress,
    );
  }
  ctx.restore();

  ctx.restore();
}

export function drawAnimatedSketchScene(
  ctx: CanvasRenderingContext2D,
  options: {
    sceneId: number;
    pose: string;
    prop: string;
    category: ThemeCategory;
    density?: VisualDensity;
    setting?: SceneSetting;
    companion?: boolean;
    mood?: SceneMood;
    seedOffset?: number;
    width: number;
    height: number;
    sceneProgress?: number;
    sceneIndex?: number;
    /** feeling of the hero at this moment (from the narration text) */
    face?: FaceParams;
  },
  timeSec = 0,
) {
  const {width, height} = options;
  const density: VisualDensity = options.density ?? 'dynamic';
  const darkMode = isDarkVisualDensity(density);
  const palette = THEME_PALETTES[options.category] ?? THEME_PALETTES.hayat_dersi;
  const rand = seededRandom(options.sceneId * 997 + (options.seedOffset ?? 42));
  const sceneProgress =
    options.sceneProgress !== undefined
      ? clamp01(options.sceneProgress)
      : timeSec > 0
        ? (timeSec % 6.5) / 6.5
        : 0.45;

  drawPaperBackground(ctx, width, height, rand, darkMode);

  const scaleFactor = Math.min(width / 720, height / 1280);
  const centerX = width / 2;
  const groundY = Math.round(height * 0.85);

  if (density === 'lino_woodcut') {
    drawLinoWoodcutScene(
      ctx,
      {
        pose: options.pose,
        prop: options.prop,
        sceneId: options.sceneId,
        accentHex: palette.accentHex,
        accentSoft: palette.accentSoft,
        sceneProgress,
      },
      width,
      height,
      groundY,
      scaleFactor,
      rand,
      timeSec,
    );
  } else if (density === 'cinematic_horizon') {
    drawCinematicHorizonScene(
      ctx,
      {
        pose: options.pose,
        prop: options.prop,
        sceneId: options.sceneId,
        accentHex: palette.accentHex,
        accentSoft: palette.accentSoft,
        sceneProgress,
      },
      width,
      height,
      groundY,
      scaleFactor,
      rand,
      timeSec,
    );
  } else {
    const activeSetting: SceneSetting = options.setting ?? 'minimal_paper';
    const activeMood: SceneMood =
      options.mood ??
      (options.pose === 'looking_up_light' || options.sceneId === 5
        ? 'luminous'
        : 'quiet');

    if (density === 'dynamic' || options.setting) {
      drawDynamicSettingBackdrop(
        ctx,
        activeSetting,
        activeMood,
        palette.accentHex,
        width,
        height,
        groundY,
        scaleFactor,
        timeSec,
      );
    } else if (options.pose === 'looking_up_light' || options.sceneId === 5) {
      const glowPulse = 1 + 0.08 * Math.sin(timeSec * 1.5);
      ctx.save();
      const shaftGrad = ctx.createLinearGradient(width * 0.72, 0, centerX, groundY);
      shaftGrad.addColorStop(0, hexToRgba(palette.accentHex, 0.14 * glowPulse));
      shaftGrad.addColorStop(1, 'rgba(244, 237, 224, 0)');
      ctx.fillStyle = shaftGrad;
      ctx.beginPath();
      ctx.moveTo(width * 0.56, 0);
      ctx.lineTo(width * 0.88, 0);
      ctx.lineTo(centerX + 170 * scaleFactor, groundY);
      ctx.lineTo(centerX - 130 * scaleFactor, groundY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    const hasCompanion = Boolean(options.companion);
    const heroScale = scaleFactor * (hasCompanion ? 1.24 : 1.48);
    const primaryX = hasCompanion ? centerX - 88 * scaleFactor : centerX;

    ctx.translate(primaryX, groundY);
    ctx.scale(heroScale, heroScale);
    ctx.translate(-primaryX, -groundY);

    activeFace = options.face ?? null;
    const handCoords = drawSceneOneCharacter(
      ctx,
      options.pose,
      options.prop,
      primaryX,
      groundY,
      rand,
      timeSec,
      '24, 24, 27',
      '#18181B',
      sceneProgress,
      palette.accentHex,
      '#F4EDE0',
    );
    activeFace = null;
    if (!handCoords.propHandledInline) {
      const propX = hasCompanion ? primaryX + 74 : handCoords.handX;
      const propY = hasCompanion && activeSetting === 'tea_room' ? groundY - 20 : handCoords.handY;
      drawSymbolicProp(
        ctx,
        options.prop,
        propX,
        propY,
        palette.accentHex,
        rand,
        timeSec,
        '24, 24, 27',
        '#F4EDE0',
        sceneProgress,
      );
    }

    if (hasCompanion) {
      drawCompanionFigure(
        ctx,
        primaryX + 148,
        groundY,
        true,
        activeSetting === 'tea_room' || options.pose === 'sitting_looking',
        timeSec,
        palette.accentHex,
      );
    }
    ctx.restore();
  }

  if (timeSec > 0) {
    drawAmbientParticles(
      ctx,
      width,
      height,
      timeSec,
      palette.accentHex,
      darkMode,
      14,
    );
  }
}

export function renderSketchFrameDataUrl(options: {
  sceneId: number;
  pose: string;
  prop: string;
  category: ThemeCategory;
  density?: VisualDensity;
  setting?: SceneSetting;
  companion?: boolean;
  mood?: SceneMood;
  seedOffset?: number;
  width?: number;
  height?: number;
}): string {
  const width = options.width ?? 720;
  const height = options.height ?? 1280;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  drawAnimatedSketchScene(
    ctx,
    {
      ...options,
      width,
      height,
    },
    0,
  );

  return canvas.toDataURL('image/jpeg', 0.92);
}
