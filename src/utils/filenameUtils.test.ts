import test from 'node:test';
import assert from 'node:assert/strict';
import {toEnglishAsciiSlug} from './filenameUtils';
import {
  buildCarouselZipFilename,
  buildScenesZipFilename,
} from './batchDownloader';

test('toEnglishAsciiSlug transliterates Turkish letters into clean English ASCII slugs', () => {
  assert.equal(
    toEnglishAsciiSlug('Çağdaş Özgürlük ve Şükran İradesi: Ütopya mı?'),
    'cagdas-ozgurluk-ve-sukran-iradesi-utopya-mi',
  );
  assert.equal(
    toEnglishAsciiSlug('İçindeki Kintsugi İzleri — Ğümüş ve Altın'),
    'icindeki-kintsugi-izleri-gumus-ve-altin',
  );
  assert.equal(toEnglishAsciiSlug('   !!!   ', 'zamansiz-video'), 'zamansiz-video');
  assert.match(toEnglishAsciiSlug('İstanbul Akşamı'), /^[a-z0-9-]+$/);
});

test('batchDownloader ZIP filenames always remain English ASCII', () => {
  const carouselZip = buildCarouselZipFilename('Kintsugi: Kırılanı Altınla Onarmak');
  const scenesZip = buildScenesZipFilename('Zamanı Yetiştirememek & Şükran');
  assert.equal(carouselZip, 'kintsugi-kirilani-altinla-onarmak-carousel-slides.zip');
  assert.equal(scenesZip, 'zamani-yetistirememek-sukran-scenes.zip');
  assert.match(carouselZip, /^[a-z0-9.-]+$/);
  assert.match(scenesZip, /^[a-z0-9.-]+$/);
});
