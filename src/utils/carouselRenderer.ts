/**
 * 4:5 Instagram / LinkedIn Carousel Slide Generator (1080x1350)
 * Renders editorial 7-slide carousel posts synchronized with the active video:
 * - Cover Slide: clean brand emblem + full wrapped title + opening hook (zero top tags)
 * - 5 Content Insight Slides: numbered cleanly 01 / 05 .. 05 / 05 (no category clutter)
 * - Closing Slide: thought-provoking reflection question + brand emblem (zero top tags)
 * Footer branding across all slides: exclusively "@zamansiz.i".
 */

import {
  drawBrandEmblem,
  ZAMANSIZ_BRAND_LOGO_URL,
} from './brandCardRenderer';
import {
  drawPaperBackground,
  drawWatercolorGlow,
  isDarkVisualDensity,
  THEME_PALETTES,
  type ThemeCategory,
  type VisualDensity,
} from './sketchRenderer';
import {
  deriveConciseCarouselCardCopy,
  deriveConciseCoverSubtitle,
} from './socialCopyGenerator';

export type OutputLanguageMode = 'tr' | 'en' | 'bilingual';

export interface CarouselSceneSource {
  id: number;
  title: string;
  caption: string;
  captionSecondary?: string;
  voiceover: string;
  carouselHeadline?: string;
  carouselSummary?: string;
  image: string;
}

export interface CarouselSlide {
  id: number;
  slideCode: string;
  roleLabel: string;
  kind: 'cover' | 'scene' | 'outro';
  caption: string;
  conciseHeadline?: string;
  conciseSummary?: string;
  sceneIndex?: number;
  dataUrl: string;
}

/**
 * Generates a topic-aware contemplative reflection question for the closing slide
 * so the carousel complements the video with a save/comment-worthy prompt.
 */
export function deriveCarouselReflectionQuestion(options: {
  videoTitle: string;
  category: ThemeCategory;
  languageMode: OutputLanguageMode;
}): string {
  const {videoTitle, category, languageMode} = options;
  const lower = videoTitle.toLocaleLowerCase('tr-TR');

  if (languageMode === 'en') {
    if (lower.includes('kintsugi')) {
      return 'Which scar are you still hiding that might actually be your deepest strength?';
    }
    if (category === 'iliskiler') {
      return 'Who in your life deserves a quieter, more honest presence from you today?';
    }
    if (category === 'psikoloji') {
      return 'Which quiet habit has been shaping your days without you noticing?';
    }
    if (category === 'filozof') {
      return 'If you paused for five quiet minutes today, what truth would surface first?';
    }
    return 'Which single sentence from this reflection feels most true for you right now?';
  }

  if (lower.includes('kintsugi')) {
    return 'Bugün hâlâ saklamaya çalıştığın hangi yara, aslında seni dönüştüren en değerli izin?';
  }
  if (lower.includes('yorgun') || lower.includes('tüken') || lower.includes('dinlen')) {
    return 'Sadece bedenini değil, zihnini gerçekten dinlendirmek için bugün neyi bırakabilirsin?';
  }
  if (lower.includes('yalnız') || lower.includes('sessiz')) {
    return 'Gürültüyü bir anlığına kıstığında, kendi içinden ilk duyduğun cümle ne oluyor?';
  }
  if (category === 'iliskiler') {
    return 'Hayatında kelimelerden çok sessizce anlaşılmayı beklediğin an hangisi?';
  }
  if (category === 'psikoloji') {
    return 'Farkında olmadan seni en çok yoran o sessiz alışkanlık bugün hangisi?';
  }
  if (category === 'filozof') {
    return 'Bu düşünceyi bugünkü hayatına tek bir küçük adımla taşısan, nereden başlardın?';
  }
  return 'Bu satırlardan bugün sana en çok dokunan ve aklında kalan cümle hangisi oldu?';
}

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawSlideChrome(options: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  pageLabel?: string;
  dotIndex?: number;
  dotCount?: number;
  footerRight: string;
  accentHex: string;
  isDarkTheme: boolean;
}) {
  const {
    ctx,
    width,
    height,
    pageLabel,
    dotIndex,
    dotCount = 0,
    footerRight,
    accentHex,
    isDarkTheme,
  } = options;
  const padX = 84;

  // Hairline editorial border + top accent bar
  ctx.strokeStyle = isDarkTheme
    ? 'rgba(250, 247, 240, 0.16)'
    : 'rgba(28, 25, 23, 0.12)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  ctx.fillStyle = accentHex;
  ctx.fillRect(36, 36, width - 72, 8);

  // Only render page counter & progress dots on the inner text slides (never on cover/outro)
  if (pageLabel) {
    ctx.font = '600 22px "IBM Plex Mono", monospace';
    ctx.fillStyle = accentHex;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(pageLabel, padX, 102);
  }

  if (dotCount > 0 && dotIndex !== undefined) {
    for (let d = 0; d < dotCount; d++) {
      const dotX = width - padX - (dotCount - 1 - d) * 24;
      ctx.beginPath();
      ctx.arc(dotX, 102, d === dotIndex ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle =
        d === dotIndex
          ? accentHex
          : isDarkTheme
            ? 'rgba(250, 247, 240, 0.22)'
            : 'rgba(28, 25, 23, 0.2)';
      ctx.fill();
    }
  }

  // Footer: exclusively @zamansiz.i on the left (no "Zamansız'ı" prefix)
  const footerY = height - 76;
  ctx.font = '500 22px "IBM Plex Mono", monospace';
  ctx.fillStyle = isDarkTheme ? '#D6D3D1' : '#3D3832';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('@zamansiz.i', padX, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = accentHex;
  ctx.fillText(footerRight, width - padX, footerY);
}

export async function renderCarouselSlides(options: {
  videoTitle: string;
  coverSubtitle?: string;
  category: ThemeCategory;
  density?: VisualDensity;
  languageMode: OutputLanguageMode;
  scenes: CarouselSceneSource[];
  includeCoverAndOutro?: boolean;
  reflectionQuestion?: string;
  brandLogoUrl?: string;
}): Promise<CarouselSlide[]> {
  const {
    videoTitle,
    coverSubtitle,
    category,
    density = 'single',
    languageMode,
    scenes,
    includeCoverAndOutro = true,
    reflectionQuestion,
    brandLogoUrl = ZAMANSIZ_BRAND_LOGO_URL,
  } = options;

  const palette = THEME_PALETTES[category] ?? THEME_PALETTES.hayat_dersi;
  const isDarkTheme = isDarkVisualDensity(density);

  const width = 1080;
  const height = 1350;
  const padX = 84;

  const [loadedImages, brandLogoImg] = await Promise.all([
    Promise.all(scenes.map((s) => loadImg(s.image))),
    loadImg(brandLogoUrl),
  ]);

  const slides: CarouselSlide[] = [];
  let slideCounter = 0;

  // 1. Cover Slide — zero top labels (no "Hayat Dersleri", no "Kapak", no page number)
  if (includeCoverAndOutro) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const rand = seededRand(907 + videoTitle.length * 19);
      if (isDarkTheme) {
        drawPaperBackground(ctx, width, height, rand, true);
      } else {
        ctx.fillStyle = '#F5F0E6';
        ctx.fillRect(0, 0, width, height);
        ctx.save();
        ctx.globalAlpha = 0.35;
        drawPaperBackground(ctx, width, height, rand, false);
        ctx.restore();
      }

      drawWatercolorGlow(
        ctx,
        width * 0.5,
        height * 0.35,
        300,
        palette.accentSoft,
      );

      drawSlideChrome({
        ctx,
        width,
        height,
        footerRight: languageMode === 'en' ? 'Swipe →' : 'Kaydır →',
        accentHex: palette.accentHex,
        isDarkTheme,
      });

      // Centered Zamansız'ı Z-hourglass emblem
      drawBrandEmblem(
        ctx,
        brandLogoImg,
        width * 0.5,
        420,
        500,
        isDarkTheme,
        palette.accentHex,
        1,
      );

      // Antique gold hairline separator
      ctx.fillStyle = palette.accentHex;
      ctx.fillRect(width * 0.5 - 64, 718, 128, 3);

      // Full wrapped editorial title (auto-scales for longer titles so nothing ever clips)
      const isLongTitle = videoTitle.trim().length > 38;
      const titleFontPx = isLongTitle ? 52 : 60;
      const titleStepPx = isLongTitle ? 64 : 74;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `700 ${titleFontPx}px "Fraunces", Georgia, serif`;
      ctx.fillStyle = isDarkTheme ? '#F5F0E6' : '#221F1C';
      const titleLines = wrapText(ctx, videoTitle, width - padX * 2).slice(0, 3);
      let cursorY = 762;
      titleLines.forEach((ln) => {
        ctx.fillText(ln, width * 0.5, cursorY);
        cursorY += titleStepPx;
      });

      // Concise cover teaser beneath title (never copies Scene 1 Reels caption verbatim)
      const teaserText = deriveConciseCoverSubtitle({
        videoTitle,
        subtitle: coverSubtitle,
        category,
        languageMode,
      });
      if (teaserText.trim()) {
        cursorY += 22;
        ctx.font = 'italic 500 30px "Fraunces", Georgia, serif';
        ctx.fillStyle = isDarkTheme ? '#D6D3D1' : '#3D3832';
        const hookLines = wrapText(ctx, teaserText, width - padX * 2 - 48).slice(
          0,
          2,
        );
        hookLines.forEach((ln) => {
          ctx.fillText(ln, width * 0.5, cursorY);
          cursorY += 42;
        });
      }

      slides.push({
        id: slideCounter + 1,
        slideCode: `Slayt ${String(slideCounter + 1).padStart(2, '0')}`,
        roleLabel: languageMode === 'en' ? 'Cover' : 'Kapak',
        kind: 'cover',
        caption: videoTitle,
        dataUrl: canvas.toDataURL('image/png'),
      });
      slideCounter += 1;
    }
  }

  // 2. Five Content / Insight Slides — numbered cleanly 01 / 05 .. 05 / 05
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const isFinalScene = i === scenes.length - 1;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    const rand = seededRand((i + 1) * 1021 + videoTitle.length * 17);
    drawPaperBackground(ctx, width, height, rand, isDarkTheme);

    drawWatercolorGlow(
      ctx,
      width * 0.5,
      height * 0.75,
      isFinalScene ? 310 : 250,
      palette.accentSoft,
    );

    const pageLabel = `${String(i + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`;
    const footerRight =
      !includeCoverAndOutro && isFinalScene
        ? languageMode === 'en'
          ? 'Save & Share'
          : 'Kaydet & Paylaş'
        : languageMode === 'en'
          ? 'Swipe →'
          : 'Kaydır →';

    drawSlideChrome({
      ctx,
      width,
      height,
      pageLabel,
      dotIndex: i,
      dotCount: scenes.length,
      footerRight,
      accentHex: palette.accentHex,
      isDarkTheme,
    });

    const cardCopy = deriveConciseCarouselCardCopy(scene, i, languageMode);

    let cursorY = 160;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    // Concise aphoristic card headline (distinct from Reels verbatim narration)
    ctx.font = '600 52px "Fraunces", Georgia, serif';
    ctx.fillStyle = isDarkTheme ? '#F5F0E6' : '#221F1C';
    const headLines = wrapText(ctx, cardCopy.headline, width - padX * 2).slice(
      0,
      2,
    );
    headLines.forEach((ln) => {
      ctx.fillText(ln, padX, cursorY);
      cursorY += 64;
    });

    // Optional concise bilingual subtitle
    if (cardCopy.secondary) {
      cursorY += 4;
      ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = isDarkTheme ? '#A8A29E' : '#3D3832';
      const secLines = wrapText(
        ctx,
        cardCopy.secondary,
        width - padX * 2,
      ).slice(0, 1);
      secLines.forEach((ln) => {
        ctx.fillText(ln, padX, cursorY);
        cursorY += 32;
      });
    }

    // Short horizontal gold rule separating concise headline from distilled note
    cursorY += 14;
    ctx.fillStyle = palette.accentHex;
    ctx.fillRect(padX, cursorY, 56, 3);
    cursorY += 22;

    // Evocative poetic reflection (up to 3 crisp lines for genuine emotional depth)
    ctx.font = '400 29px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = isDarkTheme ? '#E7E5E4' : '#3D3832';
    const bodyLines = wrapText(ctx, cardCopy.summary, width - padX * 2).slice(
      0,
      3,
    );
    bodyLines.forEach((ln) => {
      ctx.fillText(ln, padX, cursorY);
      cursorY += 42;
    });

    const img = loadedImages[i];
    const artTop = Math.max(cursorY + 30, 465);
    const artHeight = height - artTop - 118;
    const artWidth = width - padX * 2;

    if (img && artHeight > 220) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(padX, artTop, artWidth, artHeight, 22);
      ctx.clip();

      const sx = 0;
      const sy = img.height * 0.34;
      const sw = img.width;
      const sh = img.height * 0.64;

      const scale = Math.max(artWidth / sw, artHeight / sh);
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = padX + (artWidth - dw) / 2;
      const dy = artTop + (artHeight - dh) * 0.72;

      ctx.fillStyle = isDarkTheme ? '#141312' : '#F5EFE2';
      ctx.fillRect(padX, artTop, artWidth, artHeight);
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);

      ctx.strokeStyle = isDarkTheme
        ? 'rgba(250, 247, 240, 0.16)'
        : 'rgba(28, 25, 23, 0.14)';
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, artTop, artWidth, artHeight);
      ctx.restore();
    }

    slides.push({
      id: slideCounter + 1,
      slideCode: pageLabel,
      roleLabel: cardCopy.headline,
      kind: 'scene',
      caption: cardCopy.summary,
      conciseHeadline: cardCopy.headline,
      conciseSummary: cardCopy.summary,
      sceneIndex: i,
      dataUrl: canvas.toDataURL('image/png'),
    });
    slideCounter += 1;
  }

  // 3. Closing / Reflection Question Slide — zero top labels (no "Kapanış", no page number)
  if (includeCoverAndOutro) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const rand = seededRand(1543 + videoTitle.length * 29);
      if (isDarkTheme) {
        drawPaperBackground(ctx, width, height, rand, true);
      } else {
        ctx.fillStyle = '#F5F0E6';
        ctx.fillRect(0, 0, width, height);
        ctx.save();
        ctx.globalAlpha = 0.35;
        drawPaperBackground(ctx, width, height, rand, false);
        ctx.restore();
      }

      drawWatercolorGlow(
        ctx,
        width * 0.5,
        height * 0.58,
        320,
        palette.accentSoft,
      );

      drawSlideChrome({
        ctx,
        width,
        height,
        footerRight:
          languageMode === 'en' ? 'Save & Share' : 'Kaydet & Paylaş',
        accentHex: palette.accentHex,
        isDarkTheme,
      });

      const resolvedQuestion =
        reflectionQuestion?.trim() ||
        deriveCarouselReflectionQuestion({
          videoTitle,
          category,
          languageMode,
        });

      // Contemplative reflection question at top (gives the carousel unique save/comment value)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = 'italic 600 44px "Fraunces", Georgia, serif';
      ctx.fillStyle = isDarkTheme ? '#F5F0E6' : '#221F1C';
      const qLines = wrapText(
        ctx,
        resolvedQuestion,
        width - padX * 2 - 20,
      ).slice(0, 4);
      let qY = 175;
      qLines.forEach((ln) => {
        ctx.fillText(ln, width * 0.5, qY);
        qY += 58;
      });

      // Gold hairline rule
      ctx.fillStyle = palette.accentHex;
      ctx.fillRect(width * 0.5 - 56, qY + 24, 112, 3);

      // Centered Zamansız'ı Z-hourglass emblem
      const emblemCenterY = Math.max(qY + 270, 695);
      drawBrandEmblem(
        ctx,
        brandLogoImg,
        width * 0.5,
        emblemCenterY,
        445,
        isDarkTheme,
        palette.accentHex,
        1,
      );

      // Quiet closing save/share whisper
      const closingPrompt =
        languageMode === 'en'
          ? 'Save this note for a quiet moment, or share it with someone who needs it.'
          : 'Bu notu sakin bir anın için kaydet ya da ihtiyaç duyan biriyle paylaş.';
      ctx.font = '400 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = isDarkTheme ? '#D6D3D1' : '#3D3832';
      const promptLines = wrapText(ctx, closingPrompt, width - padX * 2 - 60).slice(
        0,
        2,
      );
      let pY = 1042;
      promptLines.forEach((ln) => {
        ctx.fillText(ln, width * 0.5, pY);
        pY += 40;
      });

      slides.push({
        id: slideCounter + 1,
        slideCode: `Slayt ${String(slideCounter + 1).padStart(2, '0')}`,
        roleLabel: languageMode === 'en' ? 'Closing' : 'Bitiş',
        kind: 'outro',
        caption: resolvedQuestion,
        dataUrl: canvas.toDataURL('image/png'),
      });
    }
  }

  return slides;
}
