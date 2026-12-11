import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInstagramMp4Args,
  resolveFfmpegBinary,
  unpackDeterministicAvBundle,
} from '../../server/mp4Transcoder.ts';
import {packDeterministicAvBundle} from './videoExporter';

test('buildInstagramMp4Args produces Full HD 1080x1920 H.264 High Profile AAC faststart args', () => {
  const args = buildInstagramMp4Args('/tmp/in.webm', '/tmp/out.mp4', false);
  assert.ok(args.includes('libx264'));
  assert.ok(args.includes('high'));
  assert.ok(args.includes('yuv420p'));
  assert.ok(args.includes('aac'));
  assert.ok(args.includes('+faststart'));

  const vfIdx = args.indexOf('-vf');
  assert.ok(vfIdx !== -1);
  assert.ok(args[vfIdx + 1]?.includes('scale=1080:1920:flags=lanczos'));
  assert.ok(args[vfIdx + 1]?.includes('pad=1080:1920'));
  assert.equal(args[args.length - 1], '/tmp/out.mp4');
});

test('buildInstagramMp4Args uses fast remux with faststart when remuxOnly is true', () => {
  const args = buildInstagramMp4Args('/tmp/in.mp4', '/tmp/out.mp4', true);
  assert.deepEqual(args, [
    '-y',
    '-i',
    '/tmp/in.mp4',
    '-c',
    'copy',
    '-movflags',
    '+faststart',
    '/tmp/out.mp4',
  ]);
});

test('buildInstagramMp4Args maps external audio WAV with exact durationSec clamp and CFR flags', () => {
  const args = buildInstagramMp4Args('/tmp/vid.mp4', '/tmp/out.mp4', false, {
    audioInputPath: '/tmp/aud.wav',
    durationSec: 47.5,
  });
  assert.ok(args.includes('-fflags'));
  assert.ok(args.includes('+genpts'));
  assert.ok(args.includes('/tmp/aud.wav'));
  assert.ok(args.includes('cfr'));
  assert.ok(args.includes('30'));
  const tIdx = args.indexOf('-t');
  assert.ok(tIdx !== -1);
  assert.equal(args[tIdx + 1], '47.5');
});

test('unpackDeterministicAvBundle extracts videoBuffer, audioBuffer, and durationSec from packed bundle', async () => {
  const videoBytes = new Uint8Array(512).fill(0x11);
  const audioBytes = new Uint8Array(128).fill(0x22);
  const blob = packDeterministicAvBundle({
    videoExt: 'mp4',
    videoBytes,
    audioBytes,
    durationSec: 46.25,
  });
  const unpacked = unpackDeterministicAvBundle(
    Buffer.from(await blob.arrayBuffer()),
  );
  assert.equal(unpacked.meta.videoExt, 'mp4');
  assert.equal(unpacked.meta.durationSec, 46.25);
  assert.equal(unpacked.videoBuffer.length, 512);
  assert.equal(unpacked.audioBuffer.length, 128);
  assert.equal(unpacked.videoBuffer[0], 0x11);
  assert.equal(unpacked.audioBuffer[0], 0x22);
});

test('resolveFfmpegBinary resolves an executable ffmpeg path', () => {
  const bin = resolveFfmpegBinary();
  assert.ok(bin.endsWith('ffmpeg'));
});

