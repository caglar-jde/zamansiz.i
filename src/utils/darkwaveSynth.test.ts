import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPeakStartOffsetFromSamples,
  getBarDurationSec,
  getDefaultBpmForGenre,
  MUSIC_GENRE_PROFILES,
  type MusicGenre,
} from './darkwaveSynth';

const ALL_GENRES: MusicGenre[] = [
  'darkwave',
  'lofi_piano',
  'cello_drone',
  'vinyl_guitar',
  'ambient_pad',
  'rain_piano',
  'ney_ambient',
  'noir_rhodes',
  'fireplace_strings',
];

test('every music genre has a unique key signature and synthesis architecture', () => {
  const keys = new Set<string>();
  const architectures = new Set<string>();
  const bpms = new Set<number>();

  for (const genre of ALL_GENRES) {
    const profile = MUSIC_GENRE_PROFILES[genre];
    assert.ok(profile, `Missing profile for ${genre}`);
    keys.add(profile.keySignature);
    architectures.add(profile.architecture);
    bpms.add(profile.defaultBpm);
    assert.equal(getDefaultBpmForGenre(genre), profile.defaultBpm);
  }

  assert.equal(keys.size, ALL_GENRES.length, 'Each genre should have a distinct key/mode');
  assert.equal(
    architectures.size,
    ALL_GENRES.length,
    'Each genre should have a distinct instrument synthesis architecture',
  );
  assert.equal(bpms.size, ALL_GENRES.length, 'Each genre should have a distinct default BPM');
});

test('darkwave Jakuzi profile targets 135 BPM in Bb/Gm', () => {
  const profile = MUSIC_GENRE_PROFILES.darkwave;
  assert.equal(profile.defaultBpm, 135);
  assert.ok(profile.keySignature.includes('Bb') && profile.keySignature.includes('G Minor'));
});

test('non-4/4 meters (3/4 waltz and 7/8 Anatolian aksak) compute accurate bar durations', () => {
  const waltzBar = getBarDurationSec('fireplace_strings', 60);
  assert.equal(waltzBar, 3); // 3 beats at 60 BPM = 3 seconds

  const hicazBar = getBarDurationSec('ney_ambient', 60);
  assert.equal(hicazBar, 3.5); // 7 eighth notes = 3.5 beats at 60 BPM

  const darkwaveBar = getBarDurationSec('darkwave', 120);
  assert.equal(darkwaveBar, 2); // 4 beats at 120 BPM = 2 seconds
});

test('swing and meter diversity span multiple rhythmic styles', () => {
  const meters = new Set(ALL_GENRES.map((g) => MUSIC_GENRE_PROFILES[g].meter));
  assert.ok(meters.has('4/4'));
  assert.ok(meters.has('3/4'));
  assert.ok(meters.has('7/8'));
  assert.ok(meters.has('free'));

  const swungGenres = ALL_GENRES.filter((g) => MUSIC_GENRE_PROFILES[g].swing > 0);
  assert.ok(swungGenres.includes('lofi_piano'));
  assert.ok(swungGenres.includes('noir_rhodes'));
});

test('detectPeakStartOffsetFromSamples skips quiet intro and lands right at musical climax', () => {
  const sampleRate = 8000;
  const durationSec = 90;
  const samples = new Float32Array(sampleRate * durationSec);

  // 0..24s: very quiet intro (0.04 amplitude)
  // 24..70s: loud climax drop (0.65 amplitude)
  // 70..90s: quiet outro (0.10 amplitude)
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    const amp = t < 24 ? 0.04 : t < 70 ? 0.65 : 0.1;
    samples[i] = Math.sin(2 * Math.PI * 220 * t) * amp;
  }

  const offset = detectPeakStartOffsetFromSamples(samples, sampleRate, durationSec);
  assert.ok(
    offset >= 22.5 && offset <= 25.5,
    `Expected climax offset near 23.5s, got ${offset}s`,
  );
});

test('detectPeakStartOffsetFromSamples returns 0 for short tracks or tracks already loud from start', () => {
  const sampleRate = 8000;

  // Short 18s track -> always 0
  const shortSamples = new Float32Array(sampleRate * 18).fill(0.5);
  assert.equal(detectPeakStartOffsetFromSamples(shortSamples, sampleRate, 18), 0);

  // Uniformly loud 80s track -> stays at 0
  const loudStart = new Float32Array(sampleRate * 80);
  for (let i = 0; i < loudStart.length; i++) {
    loudStart[i] = Math.sin((2 * Math.PI * 330 * i) / sampleRate) * 0.6;
  }
  assert.equal(detectPeakStartOffsetFromSamples(loudStart, sampleRate, 80), 0);
});
