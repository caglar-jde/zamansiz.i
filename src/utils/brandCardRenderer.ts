/**
 * Brand Intro & Outro 9:16 Frame Renderer for Zamansız'ı (@zamansiz.i)
 * Renders the user's matte antique gold Z-hourglass brand emblem seamlessly
 * for both the live preview canvas and the exported .mp4 vertical video.
 */

import {
  drawAmbientParticles,
  drawPaperBackground,
  drawWatercolorGlow,
  isDarkVisualDensity,
  THEME_PALETTES,
  type ThemeCategory,
  type VisualDensity,
} from './sketchRenderer';

export const ZAMANSIZ_BRAND_LOGO_URL =
  '/assets/aistudio/1a78cb9e-ae85-4b86-8983-acb48c4a664b_c2611e82.jpeg';

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function smootherstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function wrapCenteredLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, maxLines);
}

// Cache a softly edge-feathered version of the brand logo so its warm cream paper
// blends invisibly into archival paper backgrounds with zero square seam.
let cachedFeatheredLogo: {
  source: HTMLImageElement;
  canvas: HTMLCanvasElement;
} | null = null;

export function getFeatheredBrandLogoCanvas(
  logoImg: HTMLImageElement,
): HTMLCanvasElement {
  if (cachedFeatheredLogo && cachedFeatheredLogo.source === logoImg) {
    return cachedFeatheredLogo.canvas;
  }

  const size = 640;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (octx) {
    octx.drawImage(logoImg, 0, 0, size, size);
    octx.globalCompositeOperation = 'destination-in';
    const mask = octx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.34,
      size * 0.5,
      size * 0.5,
      size * 0.5,
    );
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(0.76, 'rgba(0,0,0,0.96)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    octx.fillStyle = mask;
    octx.fillRect(0, 0, size, size);
    octx.globalCompositeOperation = 'source-over';
  }

  cachedFeatheredLogo = {source: logoImg, canvas: off};
  return off;
}

export function drawBrandEmblem(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  centerX: number,
  centerY: number,
  size: number,
  isDarkTheme: boolean,
  accentHex: string,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    if (isDarkTheme) {
      // Archival bookplate medallion framing for dark slate backgrounds
      const plateSize = size * 0.94;
      const px = centerX - plateSize / 2;
      const py = centerY - plateSize / 2;

      ctx.shadowColor = 'rgba(212, 148, 58, 0.24)';
      ctx.shadowBlur = 42;
      ctx.fillStyle = '#F3EFE4';
      ctx.beginPath();
      ctx.roundRect(px, py, plateSize, plateSize, 32);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, plateSize, plateSize, 32);
      ctx.clip();
      const pad = plateSize * 0.04;
      ctx.drawImage(
        logoImg,
        px + pad,
        py + pad,
        plateSize - pad * 2,
        plateSize - pad * 2,
      );
      ctx.restore();

      ctx.strokeStyle = 'rgba(212, 148, 58, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(px + 8, py + 8, plateSize - 16, plateSize - 16, 26);
      ctx.stroke();
    } else {
      const feathered = getFeatheredBrandLogoCanvas(logoImg);
      ctx.drawImage(
        feathered,
        centerX - size / 2,
        centerY - size / 2,
        size,
        size,
      );
    }
  } else {
    // Graceful typographic emblem fallback while logo is loading
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, size * 0.28, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '700 88px "Fraunces", Georgia, serif';
    ctx.fillStyle = accentHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Z', centerX, centerY - 6);

    ctx.font = '600 26px "Fraunces", Georgia, serif';
    ctx.fillStyle = isDarkTheme ? '#FAF7F0' : '#1C1917';
    ctx.fillText("ZAMANSIZ'I", centerX, centerY + size * 0.36);
  }

  ctx.restore();
}

export interface BrandCardRenderOptions {
  kind: 'intro' | 'outro';
  width: number;
  height: number;
  logoImg: HTMLImageElement | null;
  videoTitle: string;
  closingQuote: string;
  category: ThemeCategory;
  density: VisualDensity;
  languageMode?: 'tr' | 'en' | 'bilingual';
  segmentProgress: number; // 0..1
  timeSec: number;
}

const backdropCache = new Map<string, HTMLCanvasElement>();

function getCachedBrandBackdrop(
  width: number,
  height: number,
  isDarkTheme: boolean,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${width}x${height}-${isDarkTheme ? 'dark' : 'light'}`;
  const existing = backdropCache.get(key);
  if (existing) return existing;

  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const rand = seededRand(isDarkTheme ? 881 : 307);
  if (isDarkTheme) {
    drawPaperBackground(octx, width, height, rand, true);
  } else {
    octx.fillStyle = '#F5F0E6';
    octx.fillRect(0, 0, width, height);
    octx.save();
    octx.globalAlpha = 0.32;
    drawPaperBackground(octx, width, height, rand, false);
    octx.restore();
  }

  // Subtle archival frame border baked into cached backdrop
  octx.save();
  octx.strokeStyle = isDarkTheme
    ? 'rgba(184, 137, 58, 0.28)'
    : 'rgba(184, 137, 58, 0.24)';
  octx.lineWidth = 1.5;
  octx.strokeRect(36, 36, width - 72, height - 72);
  octx.restore();

  backdropCache.set(key, off);
  return off;
}

export function drawBrandCardFrame(
  ctx: CanvasRenderingContext2D,
  options: BrandCardRenderOptions,
) {
  const {
    kind,
    width,
    height,
    logoImg,
    videoTitle,
    closingQuote,
    category,
    density,
    languageMode = 'tr',
    segmentProgress,
    timeSec,
  } = options;

  const palette = THEME_PALETTES[category] ?? THEME_PALETTES.hayat_dersi;
  const isDarkTheme = isDarkVisualDensity(density);

  const cachedBackdrop = getCachedBrandBackdrop(width, height, isDarkTheme);
  if (cachedBackdrop) {
    ctx.drawImage(cachedBackdrop, 0, 0);
  } else {
    ctx.fillStyle = isDarkTheme ? '#141312' : '#F5F0E6';
    ctx.fillRect(0, 0, width, height);
  }

  // Subtle breathing golden watercolor halo
  const haloY = kind === 'intro' ? height * 0.44 : height * 0.56;
  const haloR =
    (kind === 'outro' ? 235 : 210) + Math.sin(timeSec * 1.4) * 18;
  drawWatercolorGlow(ctx, width * 0.5, haloY, haloR, palette.accentSoft);

  // Floating ambient golden sand/light motes
  drawAmbientParticles(
    ctx,
    width,
    height,
    timeSec,
    palette.accentHex,
    isDarkTheme,
    kind === 'outro' ? 24 : 16,
  );

  if (kind === 'intro') {
    const reveal = smootherstep(Math.min(1, segmentProgress / 0.42));
    const zoom = 0.96 + segmentProgress * 0.06;
    const logoSize = 460 * zoom;
    const logoCenterY = height * 0.43;

    drawBrandEmblem(
      ctx,
      logoImg,
      width * 0.5,
      logoCenterY,
      logoSize,
      isDarkTheme,
      palette.accentHex,
      reveal,
    );

    // Chapter title softly emerging below the emblem
    const titleReveal = smootherstep(
      Math.max(0, Math.min(1, (segmentProgress - 0.18) / 0.42)),
    );
    const shortTitle = videoTitle.trim();
    if (shortTitle) {
      ctx.save();
      ctx.globalAlpha = titleReveal;

      // Delicate antique gold divider line
      const ruleW = 72 + titleReveal * 64;
      ctx.fillStyle = palette.accentHex;
      ctx.fillRect(width * 0.5 - ruleW / 2, height * 0.68, ruleW, 2);

      // Full wrapped video topic headline (no category label, never truncated)
      const isLongTitle = shortTitle.length > 36;
      const fontSize = isLongTitle ? 28 : 34;
      const lineStep = isLongTitle ? 38 : 44;
      ctx.font = `600 ${fontSize}px "Fraunces", Georgia, serif`;
      ctx.fillStyle = isDarkTheme ? '#F5F0E6' : '#221F1C';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const titleLines = wrapCenteredLines(ctx, shortTitle, width - 128, 3);
      titleLines.forEach((ln, idx) => {
        ctx.fillText(
          ln,
          width * 0.5,
          height * 0.715 + (1 - titleReveal) * 10 + idx * lineStep,
        );
      });

      ctx.restore();
    }
    return;
  }

  // OUTRO: Quiet contemplative ending while background music swells
  const quoteReveal = smootherstep(Math.min(1, segmentProgress / 0.25));
  const logoReveal = smootherstep(
    Math.max(0, Math.min(1, (segmentProgress - 0.1) / 0.32)),
  );
  const ctaReveal = smootherstep(
    Math.max(0, Math.min(1, (segmentProgress - 0.34) / 0.3)),
  );

  // Subtle fade-to-stillness only in final 12% of outro
  const tailFade =
    segmentProgress > 0.88
      ? 1 - smootherstep((segmentProgress - 0.88) / 0.12) * 0.65
      : 1;

  // Top echoing poetic quote (lets the narrator's final depth sink in)
  if (closingQuote.trim()) {
    ctx.save();
    ctx.globalAlpha = quoteReveal * tailFade;
    ctx.font = 'italic 500 32px "Fraunces", Georgia, serif';
    ctx.fillStyle = isDarkTheme ? '#F5F0E6' : '#221F1C';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const quoteLines = wrapCenteredLines(
      ctx,
      `“${closingQuote.trim()}”`,
      width - 144,
      3,
    );
    quoteLines.forEach((ln, idx) => {
      ctx.fillText(
        ln,
        width * 0.5,
        height * 0.145 + (1 - quoteReveal) * 12 + idx * 44,
      );
    });

    const ruleY = height * 0.145 + quoteLines.length * 44 + 24;
    const ruleW = 54 + quoteReveal * 56;
    ctx.fillStyle = palette.accentHex;
    ctx.fillRect(width * 0.5 - ruleW / 2, ruleY, ruleW, 2);
    ctx.restore();
  }

  // Centered Zamansız'ı emblem breathing gently with the swelled music
  const outroZoom = 0.96 + segmentProgress * 0.055;
  drawBrandEmblem(
    ctx,
    logoImg,
    width * 0.5,
    height * 0.545,
    430 * outroZoom,
    isDarkTheme,
    palette.accentHex,
    logoReveal * tailFade,
  );

  // Contemplative whisper & quiet engagement prompt near bottom
  ctx.save();
  ctx.globalAlpha = ctaReveal * tailFade;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = 'italic 400 22px "Fraunces", Georgia, serif';
  ctx.fillStyle = isDarkTheme
    ? 'rgba(245, 240, 230, 0.78)'
    : '#3D3832';
  const whisper =
    languageMode === 'en'
      ? 'Pause for a moment, and let it linger.'
      : 'Bir an dur ve bu sözün derinliğini hisset.';
  ctx.fillText(whisper, width * 0.5, height * 0.815);

  ctx.font = '500 18px "IBM Plex Mono", monospace';
  ctx.fillStyle = palette.accentHex;
  const ctaLine =
    languageMode === 'en'
      ? 'SAVE · SHARE · FOLLOW'
      : 'KAYDET · PAYLAŞ · TAKİP ET';
  ctx.fillText(ctaLine, width * 0.5, height * 0.868);
  ctx.restore();
}
