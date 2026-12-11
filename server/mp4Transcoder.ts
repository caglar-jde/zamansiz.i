import {execFile} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';

const execFileAsync = promisify(execFile);

const TRANSCODE_TMP_DIR = path.resolve(os.tmpdir(), 'zamansiz-mp4-transcode');

export function resolveFfmpegBinary(): string {
  if (fs.existsSync('/usr/bin/ffmpeg')) {
    return '/usr/bin/ffmpeg';
  }
  return 'ffmpeg';
}

export function buildInstagramMp4Args(
  inputPath: string,
  outputPath: string,
  remuxOnly = false,
  options?: {
    audioInputPath?: string;
    durationSec?: number;
  },
): string[] {
  const audioInputPath = options?.audioInputPath;
  const durationSec =
    options?.durationSec && Number.isFinite(options.durationSec) && options.durationSec > 0
      ? Number(options.durationSec.toFixed(3))
      : undefined;

  // Deterministic Dual-Stream Path: Browser supplied frame-accurate H.264 MP4/WebM video + OfflineAudioContext WAV audio
  if (audioInputPath) {
    const baseInputs = [
      '-y',
      '-fflags',
      '+genpts',
      '-i',
      inputPath,
      '-i',
      audioInputPath,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
    ];

    if (remuxOnly) {
      return [
        ...baseInputs,
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ar',
        '48000',
        ...(durationSec ? ['-t', String(durationSec)] : ['-shortest']),
        '-movflags',
        '+faststart',
        outputPath,
      ];
    }

    return [
      ...baseInputs,
      '-c:v',
      'libx264',
      '-profile:v',
      'high',
      '-level',
      '4.1',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-vsync',
      'cfr',
      '-r',
      '30',
      '-vf',
      'scale=1080:1920:flags=lanczos:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      ...(durationSec ? ['-t', String(durationSec)] : ['-shortest']),
      '-movflags',
      '+faststart',
      outputPath,
    ];
  }

  if (remuxOnly) {
    return [
      '-y',
      '-i',
      inputPath,
      '-c',
      'copy',
      ...(durationSec ? ['-t', String(durationSec)] : []),
      '-movflags',
      '+faststart',
      outputPath,
    ];
  }

  return [
    '-y',
    '-fflags',
    '+genpts',
    '-i',
    inputPath,
    '-af',
    'asetpts=PTS-STARTPTS',
    '-c:v',
    'libx264',
    '-profile:v',
    'high',
    '-level',
    '4.1',
    '-preset',
    'fast',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-vsync',
    'cfr',
    '-r',
    '30',
    '-vf',
    'setpts=PTS-STARTPTS,scale=1080:1920:flags=lanczos:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    ...(durationSec ? ['-t', String(durationSec)] : ['-shortest']),
    '-movflags',
    '+faststart',
    outputPath,
  ];
}

export interface DeterministicBundleMeta {
  videoExt: 'mp4' | 'webm';
  videoBytes: number;
  audioBytes: number;
  durationSec?: number;
}

/**
 * Unpacks custom zero-overhead deterministic A/V upload container:
 * `[4-byte uint32 BE metaLen][UTF-8 JSON meta][videoBytes][audioWavBytes]`
 */
export function unpackDeterministicAvBundle(rawBuffer: Buffer): {
  meta: DeterministicBundleMeta;
  videoBuffer: Buffer;
  audioBuffer: Buffer;
} {
  if (rawBuffer.length < 16) {
    throw new Error('Geçersiz video paket boyutu.');
  }
  const metaLen = rawBuffer.readUInt32BE(0);
  if (metaLen <= 2 || metaLen > 16384 || 4 + metaLen > rawBuffer.length) {
    throw new Error('Video paket üstverisi okunamadı.');
  }
  const metaJson = rawBuffer.subarray(4, 4 + metaLen).toString('utf8');
  const parsed = JSON.parse(metaJson) as Partial<DeterministicBundleMeta>;
  const videoBytes = Number(parsed.videoBytes ?? 0);
  const audioBytes = Number(parsed.audioBytes ?? 0);
  const videoExt = parsed.videoExt === 'mp4' ? 'mp4' : 'webm';
  const durationSec =
    typeof parsed.durationSec === 'number' && parsed.durationSec > 0
      ? parsed.durationSec
      : undefined;

  const dataStart = 4 + metaLen;
  if (
    !Number.isFinite(videoBytes) ||
    !Number.isFinite(audioBytes) ||
    videoBytes < 256 ||
    audioBytes < 44 ||
    dataStart + videoBytes + audioBytes > rawBuffer.length
  ) {
    throw new Error('Video veya ses akışı eksik görünüyor.');
  }

  return {
    meta: {videoExt, videoBytes, audioBytes, durationSec},
    videoBuffer: rawBuffer.subarray(dataStart, dataStart + videoBytes),
    audioBuffer: rawBuffer.subarray(
      dataStart + videoBytes,
      dataStart + videoBytes + audioBytes,
    ),
  };
}

export async function transcodeVideoBufferToInstagramMp4(options: {
  inputBuffer: Buffer;
  inputExt?: 'webm' | 'mp4';
  audioBuffer?: Buffer;
  durationSec?: number;
}): Promise<Buffer> {
  fs.mkdirSync(TRANSCODE_TMP_DIR, {recursive: true});

  const inputExt = options.inputExt === 'mp4' ? 'mp4' : 'webm';
  const inputName = `${crypto.randomBytes(24).toString('hex')}.${inputExt}`;
  const audioName = options.audioBuffer
    ? `${crypto.randomBytes(24).toString('hex')}.wav`
    : null;
  const outputName = `${crypto.randomBytes(24).toString('hex')}.mp4`;
  const inputPath = path.resolve(TRANSCODE_TMP_DIR, inputName);
  const audioPath = audioName
    ? path.resolve(TRANSCODE_TMP_DIR, audioName)
    : undefined;
  const outputPath = path.resolve(TRANSCODE_TMP_DIR, outputName);

  if (
    !inputPath.startsWith(TRANSCODE_TMP_DIR + path.sep) ||
    !outputPath.startsWith(TRANSCODE_TMP_DIR + path.sep) ||
    (audioPath && !audioPath.startsWith(TRANSCODE_TMP_DIR + path.sep))
  ) {
    throw new Error('Geçici dönüştürme dizini doğrulanamadı.');
  }

  try {
    fs.writeFileSync(inputPath, options.inputBuffer);
    if (audioPath && options.audioBuffer) {
      fs.writeFileSync(audioPath, options.audioBuffer);
    }
    const ffmpegBin = resolveFfmpegBinary();

    try {
      await execFileAsync(
        ffmpegBin,
        buildInstagramMp4Args(inputPath, outputPath, inputExt === 'mp4', {
          audioInputPath: audioPath,
          durationSec: options.durationSec,
        }),
        {timeout: 120_000, maxBuffer: 10 * 1024 * 1024},
      );
    } catch (remuxErr) {
      if (inputExt !== 'mp4') {
        throw remuxErr;
      }
      // If remux failed on a non-compliant MP4 input, run full H.264/AAC encode
      await execFileAsync(
        ffmpegBin,
        buildInstagramMp4Args(inputPath, outputPath, false, {
          audioInputPath: audioPath,
          durationSec: options.durationSec,
        }),
        {timeout: 120_000, maxBuffer: 10 * 1024 * 1024},
      );
    }

    return fs.readFileSync(outputPath);
  } finally {
    try {
      if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
    } catch {
      // ignore cleanup
    }
    try {
      if (audioPath && fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
    } catch {
      // ignore cleanup
    }
    try {
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    } catch {
      // ignore cleanup
    }
  }
}
