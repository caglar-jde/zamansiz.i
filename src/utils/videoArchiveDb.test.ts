import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatArchiveVideoSize,
  getArchivedVideoRecord,
  mergeLocalAndDriveArchiveEntries,
  sanitizeSnapshotForCloud,
  saveArchivedVideoRecord,
  slugifyArchiveFilename,
  type ArchivedTopicEntry,
  type ArchivedVideoSnapshot,
} from './videoArchiveDb';

test('formatArchiveVideoSize formats KB and MB cleanly for archive cards', () => {
  assert.equal(formatArchiveVideoSize(undefined), '');
  assert.equal(formatArchiveVideoSize(0), '');
  assert.equal(formatArchiveVideoSize(48_000), '47 KB');
  assert.equal(formatArchiveVideoSize(4.2 * 1024 * 1024), '4.2 MB');
});

test('slugifyArchiveFilename generates safe English ASCII filenames converting Turkish chars', () => {
  assert.equal(
    slugifyArchiveFilename('Kintsugi: Kırılan Yerlerden Altın!'),
    'kintsugi-kirilan-yerlerden-altin',
  );
  assert.equal(
    slugifyArchiveFilename('Şükran, Özşefkat ve Gürültü Çağında İçe Dönüş'),
    'sukran-ozsefkat-ve-gurultu-caginda-ice-donus',
  );
  assert.equal(slugifyArchiveFilename('///'), 'zamansiz-video');
});

test('IndexedDB archive helpers fail gracefully in Node environment without crashing', async () => {
  const saved = await saveArchivedVideoRecord({
    id: 'test-1',
    savedAt: new Date().toISOString(),
  });
  assert.equal(saved, false);
  const loaded = await getArchivedVideoRecord('test-1');
  assert.equal(loaded, null);
});

test('sanitizeSnapshotForCloud strips ephemeral blob: URLs while preserving data: voiceovers', () => {
  const snapshot = {
    topic: 'Aynaya Bakmak',
    videoTitle: 'Aynaya Bakmak',
    videoSubtitle: '',
    category: 'psikoloji',
    visualDensity: 'dynamic',
    languageMode: 'tr',
    includeIntroOutro: true,
    outroDurationSec: 8.5,
    musicGenre: 'ambient',
    musicEnabled: true,
    musicVolume: 0.3,
    synthBpm: 80,
    synthCutoff: 1200,
    includeDrums: false,
    selectedPresetId: 'adam',
    voiceEnabled: true,
    voiceVolume: 1,
    customReelsCaption: '',
    customCarouselCaption: '',
    customHashtagsText: '',
    customReflectionQuestion: '',
    scenes: [],
    sceneAudios: {
      1: 'data:audio/mpeg;base64,SUQz',
      2: 'blob:http://localhost:3000/ephemeral-id',
      3: '  data:audio/wav;base64,UklGR  ',
    },
  } as unknown as ArchivedVideoSnapshot;

  const cleaned = sanitizeSnapshotForCloud(snapshot);
  assert.deepEqual(cleaned.sceneAudios, {
    1: 'data:audio/mpeg;base64,SUQz',
    3: 'data:audio/wav;base64,UklGR',
  });
});

test('mergeLocalAndDriveArchiveEntries deduplicates by id and sorts newest-first', () => {
  const local: ArchivedTopicEntry[] = [
    {
      id: '100',
      topic: 'Yerel Video',
      category: 'hayat_dersi',
      visualDensity: 'dynamic',
      exportedAt: '2026-12-10T10:00:00.000Z',
      hasVideoBlob: true,
      hasSnapshot: true,
      syncedToDrive: false,
    },
    {
      id: '200',
      topic: 'Paylaşılan Video',
      category: 'filozof',
      visualDensity: 'dynamic',
      exportedAt: '2026-12-11T10:00:00.000Z',
      hasVideoBlob: true,
      hasSnapshot: true,
      syncedToDrive: false,
    },
  ];
  const drive: ArchivedTopicEntry[] = [
    {
      id: '200',
      topic: 'Paylaşılan Video',
      category: 'filozof',
      visualDensity: 'dynamic',
      exportedAt: '2026-12-11T10:00:00.000Z',
      hasVideoBlob: false,
      hasSnapshot: true,
      syncedToDrive: true,
      driveSnapshotFileId: 'snap-200',
      driveVideoFileId: 'vid-200',
    },
    {
      id: '300',
      topic: 'Başka Cihazdan Drive Videosu',
      category: 'psikoloji',
      visualDensity: 'dynamic',
      exportedAt: '2026-12-12T10:00:00.000Z',
      hasVideoBlob: false,
      hasSnapshot: true,
      syncedToDrive: true,
      driveSnapshotFileId: 'snap-300',
      driveVideoFileId: 'vid-300',
    },
  ];

  const merged = mergeLocalAndDriveArchiveEntries(local, drive);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].id, '300');
  assert.equal(merged[1].id, '200');
  assert.equal(merged[1].hasVideoBlob, true);
  assert.equal(merged[1].syncedToDrive, true);
  assert.equal(merged[1].driveVideoFileId, 'vid-200');
  assert.equal(merged[2].id, '100');
  assert.equal(merged[2].syncedToDrive, false);
});
