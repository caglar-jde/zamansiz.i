export const ZAMANSIZ_DRIVE_ROOT_FOLDER = "Zamansız'ı Stüdyo";

export interface SavedDriveProjectScene {
  id: number;
  title?: string;
  caption: string;
  captionSecondary?: string;
  voiceover: string;
  durationSec?: number;
  carouselHeadline?: string;
  carouselSummary?: string;
}

export interface SavedDriveProjectPayload {
  version: 1;
  savedAt: string;
  videoTitle: string;
  videoSubtitle?: string;
  topicInput: string;
  category?: string;
  scenes: SavedDriveProjectScene[];
  reelsCaption: string;
  carouselCaption: string;
  hashtagsLine: string;
  reflectionQuestion?: string;
}

export function sanitizeDriveEntryName(rawName: string, fallback = 'Proje'): string {
  const cleaned = rawName
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 90);
}

export function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function formatDriveFileSize(bytesRaw?: string | number): string {
  const bytes = Number(bytesRaw ?? 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function parseSavedDriveProject(raw: unknown): SavedDriveProjectPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.scenes) || obj.scenes.length === 0) return null;

  const scenes: SavedDriveProjectScene[] = [];
  for (let i = 0; i < obj.scenes.length; i += 1) {
    const item = obj.scenes[i];
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const caption = typeof s.caption === 'string' ? s.caption.trim() : '';
    const voiceover = typeof s.voiceover === 'string' ? s.voiceover.trim() : '';
    if (!caption && !voiceover) continue;
    scenes.push({
      id: typeof s.id === 'number' && Number.isFinite(s.id) ? s.id : i + 1,
      title: typeof s.title === 'string' ? s.title : undefined,
      caption,
      captionSecondary:
        typeof s.captionSecondary === 'string' ? s.captionSecondary : undefined,
      voiceover,
      durationSec:
        typeof s.durationSec === 'number' && Number.isFinite(s.durationSec)
          ? s.durationSec
          : undefined,
      carouselHeadline:
        typeof s.carouselHeadline === 'string' ? s.carouselHeadline : undefined,
      carouselSummary:
        typeof s.carouselSummary === 'string' ? s.carouselSummary : undefined,
    });
  }

  if (scenes.length === 0) return null;

  const videoTitle =
    typeof obj.videoTitle === 'string' && obj.videoTitle.trim()
      ? obj.videoTitle.trim()
      : 'Kaydedilen Proje';

  return {
    version: 1,
    savedAt:
      typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
    videoTitle,
    videoSubtitle:
      typeof obj.videoSubtitle === 'string' ? obj.videoSubtitle : undefined,
    topicInput:
      typeof obj.topicInput === 'string' && obj.topicInput.trim()
        ? obj.topicInput.trim()
        : videoTitle,
    category: typeof obj.category === 'string' ? obj.category : undefined,
    scenes,
    reelsCaption: typeof obj.reelsCaption === 'string' ? obj.reelsCaption : '',
    carouselCaption:
      typeof obj.carouselCaption === 'string' ? obj.carouselCaption : '',
    hashtagsLine: typeof obj.hashtagsLine === 'string' ? obj.hashtagsLine : '',
    reflectionQuestion:
      typeof obj.reflectionQuestion === 'string'
        ? obj.reflectionQuestion
        : undefined,
  };
}
