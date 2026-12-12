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
  syncedToCloud?: boolean;
  syncedToDrive?: boolean;
  driveFolderId?: string;
  driveSnapshotFileId?: string;
  driveVideoFileId?: string;
  driveVideoWebViewLink?: string;
}

/**
 * Strips ephemeral browser-session `blob:` audio URLs before persisting a
 * snapshot to Google Drive, while keeping portable `data:` audio URLs intact.
 */
export function sanitizeSnapshotForCloud(
  snapshot: ArchivedVideoSnapshot,
): ArchivedVideoSnapshot {
  if (!snapshot.sceneAudios) {
    return snapshot;
  }
  const cleanAudios: Record<number, string> = {};
  for (const [key, value] of Object.entries(snapshot.sceneAudios)) {
    const id = Number(key);
    if (!Number.isFinite(id) || typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (!trimmed || trimmed.startsWith('blob:')) continue;
    cleanAudios[id] = trimmed;
  }
  return {
    ...snapshot,
    sceneAudios: Object.keys(cleanAudios).length > 0 ? cleanAudios : undefined,
  };
}

/**
 * Merges browser-local archive entries with entries loaded from Firestore or
 * Google Drive, deduplicating by entry id (or driveSnapshotFileId) and sorting
 * newest-first.
 */
export function mergeLocalAndDriveArchiveEntries(
  localEntries: ArchivedTopicEntry[],
  remoteEntries: ArchivedTopicEntry[],
): ArchivedTopicEntry[] {
  const byId = new Map<string, ArchivedTopicEntry>();
  const snapshotIdToEntryId = new Map<string, string>();

  for (const local of localEntries) {
    byId.set(local.id, local);
    if (local.driveSnapshotFileId) {
      snapshotIdToEntryId.set(local.driveSnapshotFileId, local.id);
    }
  }

  for (const remote of remoteEntries) {
    const matchedId =
      byId.has(remote.id)
        ? remote.id
        : remote.driveSnapshotFileId
          ? snapshotIdToEntryId.get(remote.driveSnapshotFileId)
          : undefined;

    if (matchedId) {
      const existing = byId.get(matchedId)!;
      byId.set(matchedId, {
        ...existing,
        ...remote,
        id: matchedId,
        topic: remote.topic || existing.topic,
        videoTitle: remote.videoTitle || existing.videoTitle,
        hasVideoBlob: Boolean(existing.hasVideoBlob),
        hasSnapshot: Boolean(existing.hasSnapshot || remote.hasSnapshot),
        videoSizeBytes: remote.videoSizeBytes || existing.videoSizeBytes,
        syncedToCloud: Boolean(existing.syncedToCloud || remote.syncedToCloud),
        syncedToDrive: Boolean(existing.syncedToDrive || remote.syncedToDrive),
        driveFolderId: remote.driveFolderId || existing.driveFolderId,
        driveSnapshotFileId:
          remote.driveSnapshotFileId || existing.driveSnapshotFileId,
        driveVideoFileId: remote.driveVideoFileId || existing.driveVideoFileId,
        driveVideoWebViewLink:
          remote.driveVideoWebViewLink || existing.driveVideoWebViewLink,
      });
    } else {
      byId.set(remote.id, {
        ...remote,
      });
      if (remote.driveSnapshotFileId) {
        snapshotIdToEntryId.set(remote.driveSnapshotFileId, remote.id);
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    const timeA = Date.parse(a.exportedAt) || 0;
    const timeB = Date.parse(b.exportedAt) || 0;
    return timeB - timeA;
  });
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
