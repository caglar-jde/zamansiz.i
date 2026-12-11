import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPopularAlternativeHeadlines,
  sanitizeAlternativeTitles,
} from './trendingTitles';

test('sanitizeAlternativeTitles preserves 2-3 unique alternatives distinct from primaryTopic', () => {
  const result = sanitizeAlternativeTitles(
    [
      'Sessizce Tükenen Güçlü İnsanlar',
      'Herkesi İyileştirirken Kendini Unutanlar',
      'herkesi iyileştirirken kendini unutanlar',
      'İyiyim Demenin Arkasındaki Yorgunluk',
    ],
    'Sessizce Tükenen Güçlü İnsanlar',
    'tr',
  );

  assert.equal(result.length, 2);
  assert.deepEqual(result, [
    'Herkesi İyileştirirken Kendini Unutanlar',
    'İyiyim Demenin Arkasındaki Yorgunluk',
  ]);
});

test('sanitizeAlternativeTitles generates fallback popular hooks when AI returns empty list', () => {
  const trFallback = sanitizeAlternativeTitles([], 'Gölge Benlik', 'tr');
  assert.equal(trFallback.length, 3);
  assert.ok(trFallback.every((t) => t.length >= 10));

  const enFallback = sanitizeAlternativeTitles([], 'Shadow Self', 'en');
  assert.equal(enFallback.length, 3);
});

test('getPopularAlternativeHeadlines filters by category and excludes archived topics', () => {
  const fil = getPopularAlternativeHeadlines({
    categoryFilter: 'filozof',
    languageMode: 'tr',
    excludedTopicKeys: new Set(['carl jung: reddettiğin her şey gölgen olur']),
  });
  assert.ok(fil.length >= 1);
  assert.ok(fil.every((item) => item.category === 'filozof'));
  assert.ok(fil.every((item) => item.alternativeTitles.length === 3));
});
