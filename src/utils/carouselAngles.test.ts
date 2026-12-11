import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAROUSEL_ANGLES,
  getCarouselAngle,
  normalizeCarouselAngleResult,
} from './carouselAngles';

test('every carousel angle has a label, description and model instruction', () => {
  assert.equal(CAROUSEL_ANGLES.length, 5);
  for (const angle of CAROUSEL_ANGLES) {
    assert.ok(angle.label && angle.description && angle.instruction.length > 40);
  }
  assert.equal(getCarouselAngle('list').id, 'list');
  assert.equal(getCarouselAngle('nonsense').id, 'deep_dive');
});

test('normalizeCarouselAngleResult keeps exactly one slide per scene and trims text', () => {
  const result = normalizeCarouselAngleResult(
    {
      coverTitle: '  Zamanı Yetiştirememenin   5 İşareti ',
      slides: Array.from({length: 7}, (_, i) => ({
        carouselHeadline: ` Başlık ${i} `,
        carouselSummary: `Özet ${i}`,
      })),
      reflectionQuestion: 'Sen neye yetişmeye çalışıyorsun?',
      carouselCaption: 'Kaydet ve tekrar bak.',
    },
    5,
  );
  assert.equal(result.slides.length, 5);
  assert.equal(result.coverTitle, 'Zamanı Yetiştirememenin 5 İşareti');
  assert.equal(result.slides[0].carouselHeadline, 'Başlık 0');
  assert.equal(result.coverSubtitle, '');
});

test('normalizeCarouselAngleResult rejects output with too few usable slides', () => {
  assert.throws(() =>
    normalizeCarouselAngleResult(
      {slides: [{carouselHeadline: 'A', carouselSummary: 'B'}, {carouselHeadline: '', carouselSummary: 'x'}]},
      5,
    ),
  );
  assert.throws(() => normalizeCarouselAngleResult(null, 5));
});
