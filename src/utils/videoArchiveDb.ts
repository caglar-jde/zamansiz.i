import type {MusicGenre} from './darkwaveSynth';
import type {OutputLanguageMode} from './carouselRenderer';
import {toEnglishAsciiSlug} from './filenameUtils';
import type {SceneMood, SceneSetting} from './sceneVisuals';
import type {ThemeCategory, VisualDensity} from './sketchRenderer';

export interface ArchivedSceneSnapshot {
  id: number;
  code: string;
  title: string;
  timecode: string;
  durationSec: number;
  caption: string;
  captionSecondary?: string;
  voiceover: string;
  carouselHeadline?: string;
  carouselSummary?: string;
  motionNote: string;
  moodColor: string;
  setting?: SceneSetting;
  pose?: string;
  prop?: string;
  companion?: boolean;
  mood?: SceneMood;
}

export interface ArchivedVideoSnapshot {
  topic: string;
  videoTitle: string;
  videoSubtitle: string;
  category: ThemeCategory;
  visualDensity: VisualDensity;
  languageMode: OutputLanguageMode;
  includeIntroOutro: boolean;
  outroDurationSec: 6 | 8.5 | 11;
  musicGenre: MusicGenre;
  musicEnabled: boolean;
  musicVolume: number;
  synthBpm: number;
  synthCutoff: number;
  includeDrums: boolean;
  selectedPresetId: string;
  voiceEnabled: boolean;
  voiceVolume: number;
  whisperFinalScene?: boolean;
  customReelsCaption: string;
  customCarouselCaption: string;
  customHashtagsText: string;
  customReflectionQuestion: string;
  /** Carousel cover written from a different angle than the Reels title */
  carouselCoverTitle?: string;
  carouselCoverSubtitle?: string;
  scenes: ArchivedSceneSnapshot[];
  sceneAudios?: Record<number, string>;
}

export interface ArchivedVideoRecord {
  id: string;
  savedAt: string;
  videoBlob?: Blob;
  snapshot?: ArchivedVideoSnapshot;
}

export interface ArchivedTopicEntry {
  id: string;
  topic: string;
  videoTitle?: string;
  category: ThemeCategory;
  visualDensity: VisualDensity;
  exportedAt: string;
  hasVideoBlob?: boolean;
  hasSnapshot?: boolean;
  videoSizeBytes?: number;
}

const ARCHIVE_DB_NAME = 'zamansizi_video_archive_v1';
const ARCHIVE_STORE_NAME = 'videos';
const ARCHIVE_DB_VERSION = 1;

export function formatArchiveVideoSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function slugifyArchiveFilename(title: string): string {
  return toEnglishAsciiSlug(title, 'zamansiz-video', 64);
}

function openArchiveDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(ARCHIVE_DB_NAME, ARCHIVE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(ARCHIVE_STORE_NAME)) {
          db.createObjectStore(ARCHIVE_STORE_NAME, {keyPath: 'id'});
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveArchivedVideoRecord(
  record: ArchivedVideoRecord,
): Promise<boolean> {
  const db = await openArchiveDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(ARCHIVE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(ARCHIVE_STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getArchivedVideoRecord(
  id: string,
): Promise<ArchivedVideoRecord | null> {
  const db = await openArchiveDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(ARCHIVE_STORE_NAME, 'readonly');
      const store = tx.objectStore(ARCHIVE_STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as ArchivedVideoRecord | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function deleteArchivedVideoRecord(id: string): Promise<void> {
  const db = await openArchiveDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(ARCHIVE_STORE_NAME, 'readwrite');
      tx.objectStore(ARCHIVE_STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function triggerArchiveBlobDownload(
  blob: Blob,
  filenameBase: string,
  forcedExt?: 'mp4' | 'webm',
): void {
  const ext =
    forcedExt ??
    (blob.type.toLowerCase().includes('webm') ? 'webm' : 'mp4');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slugifyArchiveFilename(filenameBase)}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
