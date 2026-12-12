import type {
  ArchivedTopicEntry,
  ArchivedVideoSnapshot,
} from './videoArchiveDb';
import type {ThemeCategory, VisualDensity} from './sketchRenderer';

export const ZAMANSIZ_DRIVE_ROOT_FOLDER = "Zamansız'ı Stüdyo";
export const ZAMANSIZ_DRIVE_ARCHIVE_FOLDER = 'Arşiv';
export const ZAMANSIZ_ARCHIVE_JSON_SUFFIX = '.archive.json';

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

export interface DriveArchiveRecordPayload {
  version: 1;
  entry: ArchivedTopicEntry;
  snapshot?: ArchivedVideoSnapshot;
}

const VALID_THEME_CATEGORIES = new Set<ThemeCategory>([
  'hayat_dersi',
  'filozof',
  'psikoloji',
  'iliskiler',
]);

const VALID_VISUAL_DENSITIES = new Set<VisualDensity>([
  'dynamic',
  'single',
  'lino_woodcut',
  'cinematic_horizon',
]);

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

/**
 * Truncates a string so its UTF-8 byte length stays within `maxBytes`.
 * Required because Google Drive `appProperties` enforces a 124-byte limit
 * per key+value pair.
 */
export function truncateUtf8Bytes(input: string, maxBytes: number): string {
  const encoder = new TextEncoder();
  if (encoder.encode(input).length <= maxBytes) return input;
  let result = '';
  let byteCount = 0;
  for (const ch of input) {
    const chBytes = encoder.encode(ch).length;
    if (byteCount + chBytes > maxBytes) break;
    result += ch;
    byteCount += chBytes;
  }
  return result.trimEnd();
}

export function buildDriveArchiveAppProperties(
  entry: ArchivedTopicEntry,
): Record<string, string> {
  const props: Record<string, string> = {
    kind: 'zamansiz_archive_v1',
    archiveId: truncateUtf8Bytes(entry.id, 90),
    topic: truncateUtf8Bytes(entry.topic, 96),
    category: entry.category,
    visualDensity: entry.visualDensity,
    exportedAt: truncateUtf8Bytes(entry.exportedAt, 48),
  };
  if (entry.videoTitle) {
    props.videoTitle = truncateUtf8Bytes(entry.videoTitle, 96);
  }
  if (entry.videoSizeBytes && Number.isFinite(entry.videoSizeBytes)) {
    props.videoSizeBytes = String(Math.round(entry.videoSizeBytes));
  }
  if (entry.driveVideoFileId) {
    props.videoFileId = truncateUtf8Bytes(entry.driveVideoFileId, 96);
  }
  return props;
}

export function parseDriveArchiveAppProperties(
  file: {
    id: string;
    name: string;
    modifiedTime?: string;
    appProperties?: Record<string, string>;
  },
  archiveFolderId?: string,
): ArchivedTopicEntry | null {
  const props = file.appProperties;
  if (!props || props.kind !== 'zamansiz_archive_v1' || !props.archiveId) {
    return null;
  }
  const rawCategory = props.category as ThemeCategory;
  const category: ThemeCategory = VALID_THEME_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'hayat_dersi';
  const rawDensity = props.visualDensity as VisualDensity;
  const visualDensity: VisualDensity = VALID_VISUAL_DENSITIES.has(rawDensity)
    ? rawDensity
    : 'dynamic';
  const videoSizeBytes = props.videoSizeBytes
    ? Number(props.videoSizeBytes)
    : undefined;
  const videoFileId = props.videoFileId?.trim() || undefined;
  const topic = props.topic?.trim() || props.videoTitle?.trim() || file.name;

  return {
    id: props.archiveId,
    topic,
    videoTitle: props.videoTitle?.trim() || topic,
    category,
    visualDensity,
    exportedAt:
      props.exportedAt || file.modifiedTime || new Date().toISOString(),
    hasVideoBlob: false,
    hasSnapshot: true,
    videoSizeBytes:
      videoSizeBytes && Number.isFinite(videoSizeBytes) && videoSizeBytes > 0
        ? videoSizeBytes
        : undefined,
    syncedToDrive: true,
    driveFolderId: archiveFolderId,
    driveSnapshotFileId: file.id,
    driveVideoFileId: videoFileId,
    driveVideoWebViewLink: videoFileId
      ? `https://drive.google.com/file/d/${videoFileId}/view`
      : undefined,
  };
}

export function parseDriveArchiveRecord(
  raw: unknown,
): DriveArchiveRecordPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawEntry = obj.entry;
  if (!rawEntry || typeof rawEntry !== 'object') return null;
  const e = rawEntry as Record<string, unknown>;
  if (typeof e.id !== 'string' || !e.id.trim()) return null;

  const rawCategory = e.category as ThemeCategory;
  const category: ThemeCategory = VALID_THEME_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'hayat_dersi';
  const rawDensity = e.visualDensity as VisualDensity;
  const visualDensity: VisualDensity = VALID_VISUAL_DENSITIES.has(rawDensity)
    ? rawDensity
    : 'dynamic';

  const topic =
    typeof e.topic === 'string' && e.topic.trim()
      ? e.topic.trim()
      : typeof e.videoTitle === 'string' && e.videoTitle.trim()
        ? e.videoTitle.trim()
        : 'Arşiv Videosu';

  const entry: ArchivedTopicEntry = {
    id: e.id.trim(),
    topic,
    videoTitle:
      typeof e.videoTitle === 'string' && e.videoTitle.trim()
        ? e.videoTitle.trim()
        : topic,
    category,
    visualDensity,
    exportedAt:
      typeof e.exportedAt === 'string' && e.exportedAt.trim()
        ? e.exportedAt.trim()
        : new Date().toISOString(),
    hasVideoBlob: false,
    hasSnapshot: Boolean(obj.snapshot && typeof obj.snapshot === 'object'),
    videoSizeBytes:
      typeof e.videoSizeBytes === 'number' &&
      Number.isFinite(e.videoSizeBytes) &&
      e.videoSizeBytes > 0
        ? e.videoSizeBytes
        : undefined,
    syncedToDrive: true,
    driveFolderId:
      typeof e.driveFolderId === 'string' ? e.driveFolderId : undefined,
    driveSnapshotFileId:
      typeof e.driveSnapshotFileId === 'string'
        ? e.driveSnapshotFileId
        : undefined,
    driveVideoFileId:
      typeof e.driveVideoFileId === 'string' ? e.driveVideoFileId : undefined,
    driveVideoWebViewLink:
      typeof e.driveVideoWebViewLink === 'string'
        ? e.driveVideoWebViewLink
        : undefined,
  };

  let snapshot: ArchivedVideoSnapshot | undefined;
  if (obj.snapshot && typeof obj.snapshot === 'object') {
    const snap = obj.snapshot as ArchivedVideoSnapshot;
    if (Array.isArray(snap.scenes) && snap.scenes.length > 0) {
      snapshot = snap;
    }
  }

  return {
    version: 1,
    entry,
    snapshot,
  };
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
