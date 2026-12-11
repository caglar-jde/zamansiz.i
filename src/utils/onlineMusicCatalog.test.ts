import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_POPULAR_ONLINE_TRACKS,
  isValidOnlineMusicFilename,
  searchOnlineMusicCatalog,
} from './onlineMusicCatalog';

test('isValidOnlineMusicFilename blocks path traversal, URLs, and non-MP3 inputs', () => {
  assert.equal(isValidOnlineMusicFilename('Heartbreaking.mp3'), true);
  assert.equal(isValidOnlineMusicFilename('Night on the Docks - Sax.mp3'), true);
  assert.equal(isValidOnlineMusicFilename('../etc/passwd'), false);
  assert.equal(isValidOnlineMusicFilename('https://evil.com/x.mp3'), false);
  assert.equal(isValidOnlineMusicFilename('foo/bar.mp3'), false);
  assert.equal(isValidOnlineMusicFilename('track.wav'), false);
  assert.equal(isValidOnlineMusicFilename('track.mp3?foo=1'), false);
});

test('all curated popular tracks have valid filenames and safe proxy URLs', () => {
  assert.ok(CURATED_POPULAR_ONLINE_TRACKS.length >= 10);
  for (const track of CURATED_POPULAR_ONLINE_TRACKS) {
    assert.equal(isValidOnlineMusicFilename(track.filename), true, track.filename);
    assert.ok(track.proxyUrl.startsWith('/api/audio-proxy?file='));
  }
});

test('searchOnlineMusicCatalog supports Turkish mood keywords and category filtering', () => {
  const pianoHits = searchOnlineMusicCatalog({
    rawPieces: [],
    query: 'piyano',
    category: 'all',
  });
  assert.ok(pianoHits.length >= 2);
  assert.ok(pianoHits.some((t) => t.title === 'Iron Horse'));

  const synthOnly = searchOnlineMusicCatalog({
    rawPieces: [],
    category: 'synth',
  });
  assert.ok(synthOnly.length >= 2);
  assert.ok(synthOnly.every((t) => t.category === 'synth'));

  const liveCatalogSearch = searchOnlineMusicCatalog({
    rawPieces: [
      {
        title: 'Moonlight Echo',
        filename: 'Moonlight Echo.mp3',
        length: '00:02:45',
        feel: 'Somber, Calming',
        instruments: 'Cello, Piano',
      },
    ],
    query: 'moonlight',
    category: 'all',
  });
  assert.equal(liveCatalogSearch.length, 1);
  assert.equal(liveCatalogSearch[0].filename, 'Moonlight Echo.mp3');
});

test('popular picks are all rhythmic and browsing fill skips sleepy tracks', () => {
  assert.ok(CURATED_POPULAR_ONLINE_TRACKS.every((t) => /BPM/.test(t.subtitle)));
  const tracks = searchOnlineMusicCatalog({
    rawPieces: [
      {title: 'Sleepy Pad', filename: 'Sleepy Pad.mp3', length: '00:03:00', feel: 'Calming, Relaxed, Somber'},
      {title: 'Clown Hop', filename: 'Clown Hop.mp3', length: '00:02:00', feel: 'Bouncy, Humorous, Grooving'},
      {title: 'Night Drive', filename: 'Night Drive.mp3', length: '00:02:30', feel: 'Dark, Driving', instruments: 'Synths'},
    ],
    category: 'all',
    limit: 24,
  });
  const names = tracks.map((t) => t.title);
  assert.ok(names.includes('Night Drive'));
  assert.ok(!names.includes('Sleepy Pad'));
  assert.ok(!names.includes('Clown Hop'));
});
