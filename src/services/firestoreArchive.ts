import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  firestoreDb,
  handleFirestoreError,
} from '../firebase';
import type {
  ArchivedSceneSnapshot,
  ArchivedTopicEntry,
  ArchivedVideoSnapshot,
} from '../utils/videoArchiveDb';
import type {ThemeCategory, VisualDensity} from '../utils/sketchRenderer';

export const ARCHIVE_ENTRIES_COLLECTION = 'archiveEntries';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_CATEGORIES = new Set<ThemeCategory>([
  'hayat_dersi',
  'filozof',
  'psikoloji',
  'iliskiler',
]);
const VALID_DENSITIES = new Set<VisualDensity>([
  'dynamic',
  'single',
  'lino_woodcut',
  'cinematic_horizon',
]);

export function sanitizeFirestoreDocId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `entry_${Date.now()}`;
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function clampNumber(
  value: unknown,
  minVal: number,
  maxVal: number,
): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(maxVal, Math.max(minVal, value));
}

function sanitizeSceneForFirestore(
  scene: ArchivedSceneSnapshot,
  idx: number,
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id:
      typeof scene.id === 'number' && Number.isFinite(scene.id)
        ? scene.id
        : idx + 1,
    code: clampString(scene.code, 32, `S${idx + 1}`),
    title: clampString(scene.title, 200, `Sahne ${idx + 1}`),
    timecode: clampString(scene.timecode, 64, ''),
    durationSec: clampNumber(scene.durationSec, 1, 60) ?? 6,
    caption: clampString(scene.caption, 800, ''),
    voiceover: clampString(scene.voiceover, 1500, ''),
    motionNote: clampString(scene.motionNote, 300, ''),
    moodColor: clampString(scene.moodColor, 64, '#B8893A'),
  };
  if (scene.captionSecondary) {
    out.captionSecondary = clampString(scene.captionSecondary, 800);
  }
  if (scene.carouselHeadline) {
    out.carouselHeadline = clampString(scene.carouselHeadline, 300);
  }
  if (scene.carouselSummary) {
    out.carouselSummary = clampString(scene.carouselSummary, 800);
  }
  if (scene.setting) out.setting = clampString(scene.setting, 64);
  if (scene.pose) out.pose = clampString(scene.pose, 64);
  if (scene.prop) out.prop = clampString(scene.prop, 64);
  if (typeof scene.companion === 'boolean') out.companion = scene.companion;
  if (scene.mood) out.mood = clampString(scene.mood, 64);
  return out;
}

/**
 * Strips raw audio data URLs and enforces every volumetric/schema constraint
 * declared in `firebase-blueprint.json` before writing to Firestore.
 */
export function buildFirestoreSnapshotMap(
  snapshot: ArchivedVideoSnapshot,
): Record<string, unknown> | undefined {
  if (!Array.isArray(snapshot.scenes) || snapshot.scenes.length === 0) {
    return undefined;
  }

  const category: ThemeCategory = VALID_CATEGORIES.has(snapshot.category)
    ? snapshot.category
    : 'hayat_dersi';
  const visualDensity: VisualDensity = VALID_DENSITIES.has(
    snapshot.visualDensity,
  )
    ? snapshot.visualDensity
    : 'dynamic';

  const topic = clampString(snapshot.topic, 300) || 'Zamansız Video';
  const videoTitle = clampString(snapshot.videoTitle, 300) || topic;

  const map: Record<string, unknown> = {
    topic,
    videoTitle,
    videoSubtitle: clampString(snapshot.videoSubtitle, 400),
    category,
    visualDensity,
    languageMode: clampString(snapshot.languageMode, 16, 'tr'),
    includeIntroOutro: Boolean(snapshot.includeIntroOutro),
    outroDurationSec: clampNumber(snapshot.outroDurationSec, 1, 30) ?? 8.5,
    musicGenre: clampString(snapshot.musicGenre, 64, 'ambient'),
    musicEnabled: Boolean(snapshot.musicEnabled),
    musicVolume: clampNumber(snapshot.musicVolume, 0, 2) ?? 0.35,
    synthBpm: clampNumber(snapshot.synthBpm, 40, 220) ?? 84,
    synthCutoff: clampNumber(snapshot.synthCutoff, 100, 12000) ?? 1200,
    includeDrums: Boolean(snapshot.includeDrums),
    selectedPresetId: clampString(snapshot.selectedPresetId, 120),
    voiceEnabled: Boolean(snapshot.voiceEnabled),
    voiceVolume: clampNumber(snapshot.voiceVolume, 0, 2) ?? 1,
    whisperFinalScene: Boolean(snapshot.whisperFinalScene ?? true),
    customReelsCaption: clampString(snapshot.customReelsCaption, 4000),
    customCarouselCaption: clampString(snapshot.customCarouselCaption, 4000),
    customHashtagsText: clampString(snapshot.customHashtagsText, 1000),
    customReflectionQuestion: clampString(
      snapshot.customReflectionQuestion,
      500,
    ),
    scenes: snapshot.scenes
      .slice(0, 12)
      .map((s, idx) => sanitizeSceneForFirestore(s, idx)),
  };

  if (snapshot.carouselCoverTitle) {
    map.carouselCoverTitle = clampString(snapshot.carouselCoverTitle, 300);
  }
  if (snapshot.carouselCoverSubtitle) {
    map.carouselCoverSubtitle = clampString(
      snapshot.carouselCoverSubtitle,
      400,
    );
  }

  return map;
}

export function buildFirestoreArchiveCreatePayload(
  ownerId: string,
  entry: ArchivedTopicEntry,
  snapshot?: ArchivedVideoSnapshot,
): Record<string, unknown> {
  const safeId = sanitizeFirestoreDocId(entry.id);
  const safeOwnerId = sanitizeFirestoreDocId(ownerId);
  const category: ThemeCategory = VALID_CATEGORIES.has(entry.category)
    ? entry.category
    : 'hayat_dersi';
  const visualDensity: VisualDensity = VALID_DENSITIES.has(entry.visualDensity)
    ? entry.visualDensity
    : 'dynamic';

  const topic = clampString(entry.topic, 300) || 'Zamansız Video';
  const videoTitle = clampString(entry.videoTitle, 300) || topic;

  const docData: Record<string, unknown> = {
    id: safeId,
    ownerId: safeOwnerId,
    topic,
    videoTitle,
    category,
    visualDensity,
    exportedAt: clampString(entry.exportedAt, 64) || new Date().toISOString(),
  };

  if (snapshot?.videoSubtitle) {
    docData.videoSubtitle = clampString(snapshot.videoSubtitle, 400);
  }
  const sizeBytes = clampNumber(entry.videoSizeBytes, 0, 500_000_000);
  if (sizeBytes !== undefined) {
    docData.videoSizeBytes = Math.round(sizeBytes);
  }
  if (typeof entry.syncedToDrive === 'boolean') {
    docData.syncedToDrive = entry.syncedToDrive;
  }
  if (entry.driveFolderId) {
    docData.driveFolderId = clampString(entry.driveFolderId, 200);
  }
  if (entry.driveSnapshotFileId) {
    docData.driveSnapshotFileId = clampString(entry.driveSnapshotFileId, 200);
  }
  if (entry.driveVideoFileId) {
    docData.driveVideoFileId = clampString(entry.driveVideoFileId, 200);
  }
  if (entry.driveVideoWebViewLink) {
    docData.driveVideoWebViewLink = clampString(
      entry.driveVideoWebViewLink,
      500,
    );
  }

  if (snapshot) {
    const cleanSnapshot = buildFirestoreSnapshotMap(snapshot);
    if (cleanSnapshot) {
      docData.snapshot = cleanSnapshot;
    }
  }

  return docData;
}

export function parseFirestoreArchiveDoc(
  rawData: Record<string, unknown>,
  docId: string,
): {entry: ArchivedTopicEntry; snapshot?: ArchivedVideoSnapshot} {
  const rawCategory = rawData.category as ThemeCategory;
  const category: ThemeCategory = VALID_CATEGORIES.has(rawCategory)
    ? rawCategory
    : 'hayat_dersi';
  const rawDensity = rawData.visualDensity as VisualDensity;
  const visualDensity: VisualDensity = VALID_DENSITIES.has(rawDensity)
    ? rawDensity
    : 'dynamic';

  const topic =
    typeof rawData.topic === 'string' && rawData.topic.trim()
      ? rawData.topic.trim()
      : 'Arşiv Videosu';
  const videoTitle =
    typeof rawData.videoTitle === 'string' && rawData.videoTitle.trim()
      ? rawData.videoTitle.trim()
      : topic;

  let snapshot: ArchivedVideoSnapshot | undefined;
  if (rawData.snapshot && typeof rawData.snapshot === 'object') {
    const snap = rawData.snapshot as ArchivedVideoSnapshot;
    if (Array.isArray(snap.scenes) && snap.scenes.length > 0) {
      snapshot = {
        ...snap,
        topic: snap.topic || topic,
        videoTitle: snap.videoTitle || videoTitle,
        videoSubtitle: snap.videoSubtitle ?? '',
        category: VALID_CATEGORIES.has(snap.category) ? snap.category : category,
        visualDensity: VALID_DENSITIES.has(snap.visualDensity)
          ? snap.visualDensity
          : visualDensity,
      };
    }
  }

  const entry: ArchivedTopicEntry = {
    id: typeof rawData.id === 'string' && rawData.id.trim() ? rawData.id : docId,
    topic,
    videoTitle,
    category,
    visualDensity,
    exportedAt:
      typeof rawData.exportedAt === 'string' && rawData.exportedAt.trim()
        ? rawData.exportedAt
        : new Date().toISOString(),
    hasVideoBlob: false,
    hasSnapshot: Boolean(snapshot),
    videoSizeBytes:
      typeof rawData.videoSizeBytes === 'number' &&
      Number.isFinite(rawData.videoSizeBytes) &&
      rawData.videoSizeBytes > 0
        ? rawData.videoSizeBytes
        : undefined,
    syncedToCloud: true,
    syncedToDrive: Boolean(rawData.syncedToDrive),
    driveFolderId:
      typeof rawData.driveFolderId === 'string'
        ? rawData.driveFolderId
        : undefined,
    driveSnapshotFileId:
      typeof rawData.driveSnapshotFileId === 'string'
        ? rawData.driveSnapshotFileId
        : undefined,
    driveVideoFileId:
      typeof rawData.driveVideoFileId === 'string'
        ? rawData.driveVideoFileId
        : undefined,
    driveVideoWebViewLink:
      typeof rawData.driveVideoWebViewLink === 'string'
        ? rawData.driveVideoWebViewLink
        : undefined,
  };

  return {entry, snapshot};
}

export async function listFirestoreArchiveEntries(uid: string): Promise<{
  entries: ArchivedTopicEntry[];
  snapshots: Record<string, ArchivedVideoSnapshot>;
}> {
  const safeUid = sanitizeFirestoreDocId(uid);
  try {
    const q = query(
      collection(firestoreDb, ARCHIVE_ENTRIES_COLLECTION),
      where('ownerId', '==', safeUid),
      limit(100),
    );
    const snap = await getDocs(q);
    const entries: ArchivedTopicEntry[] = [];
    const snapshots: Record<string, ArchivedVideoSnapshot> = {};

    snap.forEach((docSnap) => {
      const parsed = parseFirestoreArchiveDoc(
        docSnap.data() as Record<string, unknown>,
        docSnap.id,
      );
      entries.push(parsed.entry);
      if (parsed.snapshot) {
        snapshots[parsed.entry.id] = parsed.snapshot;
      }
    });

    entries.sort(
      (a, b) => (Date.parse(b.exportedAt) || 0) - (Date.parse(a.exportedAt) || 0),
    );
    return {entries, snapshots};
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ARCHIVE_ENTRIES_COLLECTION);
  }
}

export async function getFirestoreArchiveSnapshot(
  entryId: string,
): Promise<ArchivedVideoSnapshot | null> {
  const safeId = sanitizeFirestoreDocId(entryId);
  const path = `${ARCHIVE_ENTRIES_COLLECTION}/${safeId}`;
  try {
    const docSnap = await getDoc(doc(firestoreDb, ARCHIVE_ENTRIES_COLLECTION, safeId));
    if (!docSnap.exists()) return null;
    const parsed = parseFirestoreArchiveDoc(
      docSnap.data() as Record<string, unknown>,
      docSnap.id,
    );
    return parsed.snapshot ?? null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFirestoreArchiveEntry(
  uid: string,
  entry: ArchivedTopicEntry,
  snapshot?: ArchivedVideoSnapshot,
): Promise<void> {
  const safeId = sanitizeFirestoreDocId(entry.id);
  const path = `${ARCHIVE_ENTRIES_COLLECTION}/${safeId}`;
  const docRef = doc(firestoreDb, ARCHIVE_ENTRIES_COLLECTION, safeId);
  const payload = buildFirestoreArchiveCreatePayload(uid, entry, snapshot);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const updateFields: Record<string, unknown> = {
        topic: payload.topic,
        videoTitle: payload.videoTitle,
        category: payload.category,
        visualDensity: payload.visualDensity,
        exportedAt: payload.exportedAt,
        updatedAt: serverTimestamp(),
      };
      if (payload.videoSubtitle !== undefined) {
        updateFields.videoSubtitle = payload.videoSubtitle;
      }
      if (payload.videoSizeBytes !== undefined) {
        updateFields.videoSizeBytes = payload.videoSizeBytes;
      }
      if (payload.snapshot !== undefined) {
        updateFields.snapshot = payload.snapshot;
      }
      await updateDoc(docRef, updateFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateFirestoreArchiveDriveSync(
  uid: string,
  entry: ArchivedTopicEntry,
  snapshot?: ArchivedVideoSnapshot,
): Promise<void> {
  const safeId = sanitizeFirestoreDocId(entry.id);
  const path = `${ARCHIVE_ENTRIES_COLLECTION}/${safeId}`;
  const docRef = doc(firestoreDb, ARCHIVE_ENTRIES_COLLECTION, safeId);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      const payload = buildFirestoreArchiveCreatePayload(uid, entry, snapshot);
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const updateFields: Record<string, unknown> = {
      syncedToDrive: Boolean(entry.syncedToDrive),
      updatedAt: serverTimestamp(),
    };
    if (entry.driveFolderId) {
      updateFields.driveFolderId = clampString(entry.driveFolderId, 200);
    }
    if (entry.driveSnapshotFileId) {
      updateFields.driveSnapshotFileId = clampString(
        entry.driveSnapshotFileId,
        200,
      );
    }
    if (entry.driveVideoFileId) {
      updateFields.driveVideoFileId = clampString(entry.driveVideoFileId, 200);
    }
    if (entry.driveVideoWebViewLink) {
      updateFields.driveVideoWebViewLink = clampString(
        entry.driveVideoWebViewLink,
        500,
      );
    }
    const sizeBytes = clampNumber(entry.videoSizeBytes, 0, 500_000_000);
    if (sizeBytes !== undefined) {
      updateFields.videoSizeBytes = Math.round(sizeBytes);
    }

    await updateDoc(docRef, updateFields);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreArchiveEntry(
  entryId: string,
): Promise<void> {
  const safeId = sanitizeFirestoreDocId(entryId);
  const path = `${ARCHIVE_ENTRIES_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(firestoreDb, ARCHIVE_ENTRIES_COLLECTION, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
