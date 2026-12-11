import {useEffect, useRef, useState} from 'react';
import {
  drawBrandCardFrame,
  ZAMANSIZ_BRAND_LOGO_URL,
} from '../utils/brandCardRenderer';
import type {ThemeCategory, VisualDensity} from '../utils/sketchRenderer';
import type {OutputLanguageMode} from '../utils/carouselRenderer';

interface BrandCardCanvasProps {
  kind: 'intro' | 'outro';
  videoTitle: string;
  closingQuote: string;
  category: ThemeCategory;
  density: VisualDensity;
  languageMode: OutputLanguageMode;
  segmentProgress?: number;
  animate?: boolean;
  className?: string;
}

export function BrandCardCanvas({
  kind,
  videoTitle,
  closingQuote,
  category,
  density,
  languageMode,
  segmentProgress,
  animate = true,
  className = '',
}: BrandCardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);
  const progressRef = useRef<number | undefined>(segmentProgress);
  const clockOriginRef = useRef<number>(
    typeof performance !== 'undefined' ? performance.now() : 0,
  );
  const [logoLoadedNonce, setLogoLoadedNonce] = useState(0);

  useEffect(() => {
    progressRef.current = segmentProgress;
  }, [segmentProgress]);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) {
        logoImgRef.current = img;
        setLogoLoadedNonce((n) => n + 1);
      }
    };
    img.src = ZAMANSIZ_BRAND_LOGO_URL;
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 720;
    const height = 1280;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const drawAt = (timeSec: number) => {
      const staticProgress = kind === 'intro' ? 0.85 : 0.62;
      const effectiveProgress =
        progressRef.current !== undefined ? progressRef.current : staticProgress;

      drawBrandCardFrame(ctx, {
        kind,
        width,
        height,
        logoImg: logoImgRef.current,
        videoTitle,
        closingQuote,
        category,
        density,
        languageMode,
        segmentProgress: effectiveProgress,
        timeSec,
      });
    };

    if (!animate || reducedMotion) {
      drawAt(0.5);
      return;
    }

    let rafId = 0;
    let lastRender = 0;
    drawAt(0.2);

    const tick = (now: number) => {
      const intervalMs = progressRef.current !== undefined ? 33 : 66;
      if (now - lastRender >= intervalMs) {
        lastRender = now;
        const timeSec = (now - clockOriginRef.current) / 1000;
        drawAt(timeSec);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    animate,
    category,
    closingQuote,
    density,
    kind,
    languageMode,
    logoLoadedNonce,
    videoTitle,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={1280}
      aria-label={
        kind === 'intro'
          ? "Zamansız'ı Açılış (Intro)"
          : "Zamansız'ı Kapanış (Outro)"
      }
      className={className}
    />
  );
}
