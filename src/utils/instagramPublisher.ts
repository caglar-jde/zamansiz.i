const STAGED_MEDIA_FILENAME_REGEX = /^[a-f0-9]{48}\.(jpg|mp4)$/;
const JPEG_DATA_URL_PREFIX = /^data:image\/jpe?g;base64,/i;

export const MAX_INSTAGRAM_CAPTION_CHARS = 2200;
export const MAX_INSTAGRAM_HASHTAGS = 5;
export const MIN_CAROUSEL_SLIDES = 2;
export const MAX_CAROUSEL_SLIDES = 10;
export const MAX_CAROUSEL_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB Meta limit

export function isValidStagedMediaFilename(filename: string): boolean {
  return STAGED_MEDIA_FILENAME_REGEX.test(filename);
}

export function isTrustedOAuthOrigin(
  eventOrigin: string,
  currentOrigin: string,
): boolean {
  return Boolean(eventOrigin && currentOrigin && eventOrigin === currentOrigin);
}

export function normalizeInstagramCaption(
  caption: string,
  hashtagsLine = '',
): string {
  const cleanCaption = caption.replace(/\r\n/g, '\n').trim();
  const cleanTags = hashtagsLine
    .trim()
    .split(/\s+/)
    .filter((token) => {
      if (!token.startsWith('#') || token.length <= 1) return false;
      const lower = token.toLowerCase();
      return !lower.includes('zamansiz');
    })
    .slice(0, MAX_INSTAGRAM_HASHTAGS)
    .join(' ');

  const combined =
    cleanCaption && cleanTags
      ? `${cleanCaption}\n\n${cleanTags}`
      : cleanCaption || cleanTags;

  if (combined.length <= MAX_INSTAGRAM_CAPTION_CHARS) {
    return combined;
  }

  const sliced = combined.slice(0, MAX_INSTAGRAM_CAPTION_CHARS - 1);
  const lastBreak = Math.max(sliced.lastIndexOf(' '), sliced.lastIndexOf('\n'));
  return `${(lastBreak > 100 ? sliced.slice(0, lastBreak) : sliced).trimEnd()}…`;
}

export function decodeAndValidateCarouselJpegs(
  dataUrls: unknown,
): {ok: true; buffers: Buffer[]} | {ok: false; error: string} {
  if (!Array.isArray(dataUrls)) {
    return {ok: false, error: 'Kaydırmalı post görselleri liste olarak gönderilmelidir.'};
  }
  if (
    dataUrls.length < MIN_CAROUSEL_SLIDES ||
    dataUrls.length > MAX_CAROUSEL_SLIDES
  ) {
    return {
      ok: false,
      error: `Instagram kaydırmalı post için ${MIN_CAROUSEL_SLIDES} ile ${MAX_CAROUSEL_SLIDES} arasında JPEG görsel gereklidir.`,
    };
  }

  const buffers: Buffer[] = [];
  for (let i = 0; i < dataUrls.length; i += 1) {
    const raw = dataUrls[i];
    if (typeof raw !== 'string' || !JPEG_DATA_URL_PREFIX.test(raw)) {
      return {
        ok: false,
        error: `Slayt ${i + 1} geçerli bir JPEG görseli değil.`,
      };
    }
    const base64Part = raw.replace(JPEG_DATA_URL_PREFIX, '').trim();
    const buf = Buffer.from(base64Part, 'base64');
    if (buf.length < 4 || buf.length > MAX_CAROUSEL_IMAGE_BYTES) {
      return {
        ok: false,
        error: `Slayt ${i + 1} boyutu Instagram sınırlarının (8 MB) dışında.`,
      };
    }
    // Verify JPEG SOI marker (FF D8 FF)
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      return {
        ok: false,
        error: `Slayt ${i + 1} geçerli JPEG imzası taşımıyor.`,
      };
    }
    buffers.push(buf);
  }

  return {ok: true, buffers};
}

export function parseMetaGraphError(payload: unknown): string {
  if (!payload || typeof payload !== 'object') {
    return 'Instagram API isteği tamamlanamadı.';
  }
  const errObj = (payload as {error?: Record<string, unknown>}).error;
  if (!errObj || typeof errObj !== 'object') {
    return 'Instagram API isteği tamamlanamadı.';
  }

  const code = Number(errObj['code'] ?? 0);
  const subcode = Number(errObj['error_subcode'] ?? 0);
  const message = String(errObj['message'] ?? '').trim();
  const userMsg = String(errObj['error_user_msg'] ?? '').trim();

  if (code === 190) {
    return 'Instagram oturumunun süresi dolmuş. Lütfen hesabınızı yeniden bağlayın.';
  }
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    return 'Instagram API saatlik paylaşım sınırına ulaşıldı. Bir süre sonra tekrar deneyin.';
  }
  if (
    code === 9004 ||
    subcode === 2207052 ||
    /media.*download|could not be fetched|uri.*not.*accessible/i.test(
      `${message} ${userMsg}`,
    )
  ) {
    return 'Meta sunucuları geçici medya dosyasına erişemedi. Uygulamayı Paylaşılan URL (Shared App URL) üzerinden açıp tekrar deneyin.';
  }
  if (code === 10 || code === 200 || /permission/i.test(message)) {
    return 'Meta uygulamasında "instagram_content_publish" veya bağlı Facebook Sayfası izni eksik görünüyor.';
  }

  return userMsg || message || 'Instagram API paylaşım sırasında hata döndürdü.';
}
