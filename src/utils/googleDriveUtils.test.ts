import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveArchiveAppProperties,
  escapeDriveQueryValue,
  formatDriveFileSize,
  parseDriveArchiveAppProperties,
  parseDriveArchiveRecord,
  parseSavedDriveProject,
  sanitizeDriveEntryName,
  truncateUtf8Bytes,
} from './googleDriveUtils';

test('sanitizeDriveEntryName strips illegal path characters and enforces length limit', () => {
  assert.equal(
    sanitizeDriveEntryName('  Kintsugi: Kırılan / Yerlerden * Altın  '),
    'Kintsugi Kırılan Yerlerden Altın',
  );
  assert.equal(sanitizeDriveEntryName('///   '), 'Proje');
  assert.equal(sanitizeDriveEntryName('a'.repeat(120)).length, 90);
});

test('escapeDriveQueryValue escapes single quotes and backslashes for Drive query API', () => {
  assert.equal(
    escapeDriveQueryValue("Zamansız'ı \\ Stüdyo"),
    "Zamansız\\'ı \\\\ Stüdyo",
  );
});

test('formatDriveFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatDriveFileSize(0), '—');
  assert.equal(formatDriveFileSize(512), '512 B');
  assert.equal(formatDriveFileSize(2048), '2.0 KB');
  assert.equal(formatDriveFileSize(3 * 1024 * 1024), '3.0 MB');
});

test('parseSavedDriveProject validates valid JSON project exports and rejects malformed inputs', () => {
  assert.equal(parseSavedDriveProject(null), null);
  assert.equal(parseSavedDriveProject({videoTitle: 'Empty', scenes: []}), null);

  const parsed = parseSavedDriveProject({
    videoTitle: 'Kintsugi Sanatı',
    topicInput: 'Kintsugi',
    scenes: [
      {
        id: 1,
        title: 'Giriş',
        caption: 'Kırık olan değerlidir.',
        voiceover: 'Kırık yerlerden ışık sızar.',
      },
    ],
    reelsCaption: 'Kısa açıklama',
    carouselCaption: 'Post açıklaması',
    hashtagsLine: '#zamansizi #kintsugi',
  });

  assert.ok(parsed);
  assert.equal(parsed?.videoTitle, 'Kintsugi Sanatı');
  assert.equal(parsed?.scenes.length, 1);
  assert.equal(parsed?.hashtagsLine, '#zamansizi #kintsugi');
});

test('truncateUtf8Bytes strictly respects UTF-8 byte budget for Turkish multi-byte characters', () => {
  const longTurkish =
    'Şükran, Özşefkat ve Gürültü Çağında İçe Dönüş Üzerine Derin Bir Felsefi Yolculuk Başlıyor';
  const truncated = truncateUtf8Bytes(longTurkish, 60);
  assert.ok(new TextEncoder().encode(truncated).length <= 60);
  assert.ok(truncated.length > 0);
});

test('buildDriveArchiveAppProperties and parseDriveArchiveAppProperties round-trip cleanly within Drive 124-byte limit', () => {
  const props = buildDriveArchiveAppProperties({
    id: '1735000000000',
    topic: 'Aynaya Baktığında Gördüğün Kişi Gerçekten Sen Misin?',
    videoTitle: 'Aynaya Baktığında Gördüğün Kişi',
    category: 'psikoloji',
    visualDensity: 'dynamic',
    exportedAt: '2026-12-12T10:00:00.000Z',
    videoSizeBytes: 5_242_880,
    driveVideoFileId: 'video-file-123',
  });

  const encoder = new TextEncoder();
  for (const [k, v] of Object.entries(props)) {
    assert.ok(
      encoder.encode(k).length + encoder.encode(v).length <= 124,
      `appProperty ${k} exceeded Drive 124-byte limit`,
    );
  }

  const parsed = parseDriveArchiveAppProperties(
    {
      id: 'snap-file-456',
      name: 'aynaya-baktiginda.archive.json',
      appProperties: props,
    },
    'folder-789',
  );
  assert.ok(parsed);
  assert.equal(parsed?.id, '1735000000000');
  assert.equal(parsed?.category, 'psikoloji');
  assert.equal(parsed?.syncedToDrive, true);
  assert.equal(parsed?.driveSnapshotFileId, 'snap-file-456');
  assert.equal(parsed?.driveVideoFileId, 'video-file-123');
  assert.equal(parsed?.driveFolderId, 'folder-789');
  assert.equal(parsed?.videoSizeBytes, 5_242_880);
});

test('parseDriveArchiveRecord validates archive JSON payloads', () => {
  assert.equal(parseDriveArchiveRecord(null), null);
  assert.equal(parseDriveArchiveRecord({entry: {}}), null);

  const parsed = parseDriveArchiveRecord({
    version: 1,
    entry: {
      id: 'entry-1',
      topic: 'Kintsugi',
      videoTitle: 'Kintsugi Sanatı',
      category: 'filozof',
      visualDensity: 'dynamic',
      exportedAt: '2026-12-12T10:00:00.000Z',
      videoSizeBytes: 4_100_000,
    },
    snapshot: {
      topic: 'Kintsugi',
      videoTitle: 'Kintsugi Sanatı',
      scenes: [{id: 1, caption: 'Kırık olan değerlidir.', voiceover: 'Test'}],
    },
  });

  assert.ok(parsed);
  assert.equal(parsed?.entry.id, 'entry-1');
  assert.equal(parsed?.entry.syncedToDrive, true);
  assert.equal(parsed?.snapshot?.scenes.length, 1);
});
