import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildFirestoreArchiveCreatePayload,
  buildFirestoreSnapshotMap,
  parseFirestoreArchiveDoc,
  sanitizeFirestoreDocId,
} from './src/services/firestoreArchive';
import type {
  ArchivedTopicEntry,
  ArchivedVideoSnapshot,
} from './src/utils/videoArchiveDb';

const RULES_TEXT = fs.readFileSync(
  path.resolve('firestore.rules'),
  'utf-8',
);

const BLUEPRINT = JSON.parse(
  fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf-8'),
);

test('firestore.rules enforces default-deny catch-all, verified users, owner scoping, server timestamps, and strict schema keys', () => {
  assert.match(RULES_TEXT, /rules_version\s*=\s*'2';/);
  assert.match(
    RULES_TEXT,
    /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;/,
  );
  assert.match(RULES_TEXT, /request\.auth\.token\.email_verified == true/);
  assert.match(
    RULES_TEXT,
    /allow list: if isSignedIn\(\)\s*&& existing\(\)\.ownerId == request\.auth\.uid;/,
  );
  assert.match(RULES_TEXT, /incoming\(\)\.createdAt == request\.time/);
  assert.match(RULES_TEXT, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(RULES_TEXT, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(RULES_TEXT, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(RULES_TEXT, /data\.keys\(\)\.hasOnly\(/);
  assert.match(RULES_TEXT, /snap\.scenes\.size\(\) <= 12/);
});

test('firebase-blueprint.json matches /archiveEntries/{entryId} collection and required ArchiveEntry fields', () => {
  assert.ok(BLUEPRINT.entities?.ArchiveEntry);
  assert.ok(BLUEPRINT.firestore?.['/archiveEntries/{entryId}']);
  const required = BLUEPRINT.entities.ArchiveEntry.required as string[];
  for (const key of [
    'id',
    'ownerId',
    'topic',
    'videoTitle',
    'category',
    'visualDensity',
    'exportedAt',
    'createdAt',
    'updatedAt',
  ]) {
    assert.ok(required.includes(key), `Missing required field ${key}`);
  }
});

test('sanitizeFirestoreDocId blocks path poisoning and enforces blueprint regex', () => {
  assert.equal(sanitizeFirestoreDocId('entry-123_abc'), 'entry-123_abc');
  assert.match(
    sanitizeFirestoreDocId('../admin/../../hack!'),
    /^[a-zA-Z0-9_-]{1,128}$/,
  );
  assert.ok(sanitizeFirestoreDocId('a'.repeat(300)).length <= 128);
});

test('buildFirestoreArchiveCreatePayload strips raw sceneAudios, clamps oversized strings, and caps scenes at 12', () => {
  const entry: ArchivedTopicEntry = {
    id: '1735000000001',
    topic: 'A'.repeat(450),
    videoTitle: 'B'.repeat(450),
    category: 'psikoloji',
    visualDensity: 'dynamic',
    exportedAt: '2026-12-12T12:00:00.000Z',
    videoSizeBytes: 6_500_000,
    syncedToDrive: true,
    driveVideoFileId: 'drive-vid-1',
  };

  const scenes = Array.from({length: 18}, (_, i) => ({
    id: i + 1,
    code: `S${i + 1}`,
    title: `Sahne ${i + 1}`,
    timecode: `00:0${i}`,
    durationSec: 6,
    caption: 'Kısa metin',
    voiceover: 'Seslendirme metni',
    motionNote: 'Yavaş yakınlaşma',
    moodColor: '#B8893A',
  }));

  const snapshot = {
    topic: 'A'.repeat(450),
    videoTitle: 'B'.repeat(450),
    videoSubtitle: 'Alt başlık',
    category: 'psikoloji',
    visualDensity: 'dynamic',
    languageMode: 'tr',
    includeIntroOutro: true,
    outroDurationSec: 8.5,
    musicGenre: 'ambient',
    musicEnabled: true,
    musicVolume: 0.35,
    synthBpm: 84,
    synthCutoff: 1200,
    includeDrums: false,
    selectedPresetId: 'adam',
    voiceEnabled: true,
    voiceVolume: 1,
    customReelsCaption: 'R'.repeat(5000),
    customCarouselCaption: 'C'.repeat(5000),
    customHashtagsText: '#zamansizi',
    customReflectionQuestion: 'Soru?',
    scenes,
    sceneAudios: {
      1: 'data:audio/mpeg;base64,SUQzAAAAAA==',
    },
  } as unknown as ArchivedVideoSnapshot;

  const payload = buildFirestoreArchiveCreatePayload('user_uid_123', entry, snapshot);
  assert.equal((payload.topic as string).length, 300);
  assert.equal((payload.videoTitle as string).length, 300);
  const snapMap = payload.snapshot as Record<string, unknown>;
  assert.ok(snapMap);
  assert.equal('sceneAudios' in snapMap, false);
  assert.equal((snapMap.scenes as unknown[]).length, 12);
  assert.equal((snapMap.customReelsCaption as string).length, 4000);

  const parsed = parseFirestoreArchiveDoc(payload, '1735000000001');
  assert.equal(parsed.entry.syncedToCloud, true);
  assert.equal(parsed.entry.syncedToDrive, true);
  assert.equal(parsed.snapshot?.scenes.length, 12);
});

test('buildFirestoreSnapshotMap returns undefined when scenes array is empty', () => {
  const emptySnap = {
    topic: 'Test',
    videoTitle: 'Test',
    videoSubtitle: '',
    category: 'hayat_dersi',
    visualDensity: 'dynamic',
    scenes: [],
  } as unknown as ArchivedVideoSnapshot;
  assert.equal(buildFirestoreSnapshotMap(emptySnap), undefined);
});
