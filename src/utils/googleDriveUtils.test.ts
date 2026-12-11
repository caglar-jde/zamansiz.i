import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeDriveQueryValue,
  formatDriveFileSize,
  parseSavedDriveProject,
  sanitizeDriveEntryName,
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
