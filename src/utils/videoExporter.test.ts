import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveSubtitleChunk,
  getActiveSubtitleState,
  packDeterministicAvBundle,
} from './videoExporter';

test('getActiveSubtitleState advances activeWordIndex progressively for short synced text', () => {
  const text = 'Bir vazo kırıldığında hemen çöpe atarsın.';
  const start = getActiveSubtitleState(text, 0, 10);
  const mid = getActiveSubtitleState(text, 0.5, 10);
  const end = getActiveSubtitleState(text, 0.99, 10);

  assert.equal(start.chunkStartIndex, 0);
  assert.equal(start.activeWordIndex, 0);
  assert.ok(mid.activeWordIndex > start.activeWordIndex);
  assert.equal(end.activeWordIndex, end.words.length - 1);
  assert.equal(start.words.join(' '), text);
});

test('getActiveSubtitleChunk splits long narration into balanced chunks without losing words', () => {
  const words = Array.from({length: 22}, (_, i) => `kelime${i + 1}`);
  const text = words.join(' ');

  const first = getActiveSubtitleChunk(text, 0.05, 10);
  const last = getActiveSubtitleChunk(text, 0.95, 10);

  assert.equal(first.chunkStartIndex, 0);
  assert.ok(first.chunkText.startsWith('kelime1'));
  assert.ok(last.chunkStartIndex > 0);
  assert.ok(last.chunkText.endsWith('kelime22'));
});

test('getActiveSubtitleState handles empty strings gracefully', () => {
  const empty = getActiveSubtitleState('   ', 0.5, 10);
  assert.deepEqual(empty.words, []);
  assert.equal(empty.activeWordIndex, -1);
  assert.equal(empty.chunkStartIndex, 0);
});

test('packDeterministicAvBundle writes valid uint32 metadata length and exact video/audio slices', async () => {
  const fakeVideo = new Uint8Array(300).fill(0x2a);
  const fakeAudio = new Uint8Array(64).fill(0x55);
  const bundle = packDeterministicAvBundle({
    videoExt: 'mp4',
    videoBytes: fakeVideo,
    audioBytes: fakeAudio,
    durationSec: 44.3,
  });

  assert.equal(bundle.type, 'application/x-zamansiz-av');
  const ab = await bundle.arrayBuffer();
  const view = new DataView(ab);
  const metaLen = view.getUint32(0, false);
  const metaJson = JSON.parse(
    new TextDecoder().decode(new Uint8Array(ab, 4, metaLen)),
  ) as {videoExt: string; videoBytes: number; audioBytes: number; durationSec: number};

  assert.equal(metaJson.videoExt, 'mp4');
  assert.equal(metaJson.videoBytes, 300);
  assert.equal(metaJson.audioBytes, 64);
  assert.equal(metaJson.durationSec, 44.3);
  assert.equal(ab.byteLength, 4 + metaLen + 300 + 64);
});

