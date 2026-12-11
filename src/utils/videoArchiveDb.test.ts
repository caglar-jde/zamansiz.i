import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatArchiveVideoSize,
  getArchivedVideoRecord,
  saveArchivedVideoRecord,
  slugifyArchiveFilename,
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
