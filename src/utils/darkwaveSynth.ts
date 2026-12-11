/**
 * Distinct Multi-Genre Procedural Web Audio Music Engine
 * Every genre has its own musical key/mode, meter/groove, stereo staging,
 * and dedicated instrument synthesis architecture so tracks never sound alike.
 */

export type MusicGenre =
  | 'darkwave'
  | 'lofi_piano'
  | 'ambient_pad'
  | 'cello_drone'
  | 'vinyl_guitar'
  | 'rain_piano'
  | 'ney_ambient'
  | 'noir_rhodes'
  | 'fireplace_strings';

export type MusicalMeter = '4/4' | '3/4' | '7/8' | 'free';

export interface MusicGenreProfile {
  genre: MusicGenre;
  keySignature: string;
  meter: MusicalMeter;
  beatsPerBar: number;
  defaultBpm: number;
  swing: number;
  hasDrumsByDefault: boolean;
  architecture: string;
}

export const MUSIC_GENRE_PROFILES: Record<MusicGenre, MusicGenreProfile> = {
  darkwave: {
    genre: 'darkwave',
    keySignature: 'Bb Major / G Minor (Koca Bir Saçmalık)',
    meter: '4/4',
    beatsPerBar: 4,
    defaultBpm: 135,
    swing: 0,
    hasDrumsByDefault: true,
    architecture: '135bpm-jakuzi-fantezi-muzik-straight-8th-bass + tape-saturated-juno-chords + baritone-coldwave-hook + linndrum-gated-kit',
  },
  lofi_piano: {
    genre: 'lofi_piano',
    keySignature: 'F Major 9 / D Minor 9',
    meter: '4/4',
    beatsPerBar: 4,
    defaultBpm: 78,
    swing: 0.58,
    hasDrumsByDefault: true,
    architecture: 'vinyl-hiss + tape-warble-jazz-piano + boom-bap-kit',
  },
  cello_drone: {
    genre: 'cello_drone',
    keySignature: 'C Minor',
    meter: '4/4',
    beatsPerBar: 4,
    defaultBpm: 66,
    swing: 0,
    hasDrumsByDefault: false,
    architecture: 'formant-bowed-cello-vibrato + contrabass-drone + violin-fifths',
  },
  vinyl_guitar: {
    genre: 'vinyl_guitar',
    keySignature: 'E Major / C# Minor',
    meter: '4/4',
    beatsPerBar: 4,
    defaultBpm: 96,
    swing: 0,
    hasDrumsByDefault: true,
    architecture: 'chorus-plucked-electric-guitar + ping-pong-delay + fretless-bass',
  },
  ambient_pad: {
    genre: 'ambient_pad',
    keySignature: 'D Lydian',
    meter: 'free',
    beatsPerBar: 4,
    defaultBpm: 58,
    swing: 0,
    hasDrumsByDefault: false,
    architecture: 'additive-lydian-clouds + inharmonic-fm-glass-bells + sub-swell',
  },
  rain_piano: {
    genre: 'rain_piano',
    keySignature: 'Eb Major',
    meter: '4/4',
    beatsPerBar: 4,
    defaultBpm: 64,
    swing: 0,
    hasDrumsByDefault: false,
    architecture: 'stereo-rain-bed + raindrop-pings + hammer-felt-nocturne-piano',
  },
  ney_ambient: {
    genre: 'ney_ambient',
    keySignature: 'D Hicaz Makam',
    meter: '7/8',
    beatsPerBar: 3.5,
    defaultBpm: 68,
    swing: 0,
    hasDrumsByDefault: true,
    architecture: 'glissando-breathy-ney + open-fifth-tanbur-drone + 7/8-bendir',
  },
  noir_rhodes: {
    genre: 'noir_rhodes',
    keySignature: 'Bb Minor 9',
    meter: '4/4',
    beatsPerBar: 4,
    defaultBpm: 84,
    swing: 0.6,
    hasDrumsByDefault: true,
    architecture: 'fm-bell-tine-rhodes-tremolo + brushed-jazz-ride + gliding-sub',
  },
  fireplace_strings: {
    genre: 'fireplace_strings',
    keySignature: 'G Major',
    meter: '3/4',
    beatsPerBar: 3,
    defaultBpm: 72,
    swing: 0,
    hasDrumsByDefault: false,
    architecture: 'hearth-ember-crackle + 3/4-waltz-harp-arpeggio + chamber-viola',
  },
};

export interface DarkwaveSynthOptions {
  genre?: MusicGenre;
  bpm?: number;
  filterCutoff?: number;
  includeDrums?: boolean;
  externalAudioUrl?: string;
  startAtPeak?: boolean;
  fadeInSec?: number;
  onPeakOffsetDetected?: (offsetSec: number) => void;
}

/**
 * Pure waveform energy & climax ("patlama noktası") detector.
 * Scans mono PCM samples in 0.5s RMS windows to find the entry of the strongest
 * musical section so short 35–45s Reels/Shorts videos open straight on the hit
 * instead of a quiet 30-second instrumental intro.
 */
/** Length of the library-track clip the server sends (60 s Reels + intro/outro headroom). */
export const MUSIC_CLIP_DURATION_SEC = 75;

/** True for a library track URL the server has already cut to start at the right point. */
export function isPreTrimmedMusicUrl(url?: string | null): boolean {
  return Boolean(url && /[?&]clip=(peak|start)(&|$)/.test(url));
}

export function detectPeakStartOffsetFromSamples(
  samples: Float32Array,
  sampleRate: number,
  durationSec: number,
): number {
  if (!samples.length || sampleRate <= 0 || durationSec < 22) {
    return 0;
  }

  const windowSec = 0.5;
  const stepSamples = Math.max(1, Math.floor(sampleRate * windowSec));
  const numWindows = Math.floor(samples.length / stepSamples);
  if (numWindows < 16) return 0;

  const rms: number[] = new Array(numWindows);
  let maxRms = 0;
  for (let w = 0; w < numWindows; w++) {
    const start = w * stepSamples;
    const end = Math.min(samples.length, start + stepSamples);
    let sumSq = 0;
    // Stride by 4 for fast analysis (<4ms on a 3-minute track)
    let count = 0;
    for (let i = start; i < end; i += 4) {
      const v = samples[i];
      sumSq += v * v;
      count++;
    }
    const val = count > 0 ? Math.sqrt(sumSq / count) : 0;
    rms[w] = val;
    if (val > maxRms) maxRms = val;
  }

  if (maxRms < 0.015) return 0;

  // Keep enough runway at the end (~22% or at least 26s left) so playback stays rich
  const minWindow = Math.min(numWindows - 8, Math.floor(3 / windowSec));
  const maxAllowedSec = Math.max(4, Math.min(durationSec * 0.72, durationSec - 24));
  const maxWindow = Math.min(numWindows - 4, Math.floor(maxAllowedSec / windowSec));
  if (maxWindow <= minWindow) return 0;

  // Compute 4-second forward average energy (sustained section energy, not a single drum transient)
  const sustainWindows = Math.max(4, Math.round(4 / windowSec));
  const sustainEnergy: number[] = new Array(numWindows).fill(0);
  let peakSustain = 0;
  for (let w = minWindow; w <= maxWindow; w++) {
    let sum = 0;
    let cnt = 0;
    for (let k = 0; k < sustainWindows && w + k < numWindows; k++) {
      sum += rms[w + k];
      cnt++;
    }
    const avg = cnt > 0 ? sum / cnt : 0;
    sustainEnergy[w] = avg;
    if (avg > peakSustain) peakSustain = avg;
  }

  if (peakSustain <= 0.01) return 0;

  // If the track already starts near peak energy in the first 4 seconds, start at 0
  const introAvg =
    (rms[2] + rms[3] + rms[4] + rms[5] + rms[6] + rms[7]) / 6;
  if (introAvg >= peakSustain * 0.86) {
    return 0;
  }

  // Find the first dramatic entry into a sustained high-energy section (>= 78% of peak sustain)
  // weighted by positive jump over the preceding 2 seconds (true "drop / patlama" entry!)
  let bestWindow = minWindow;
  let bestScore = -1;
  for (let w = minWindow; w <= maxWindow; w++) {
    const cur = sustainEnergy[w];
    if (cur < peakSustain * 0.72) continue;
    const prevStart = Math.max(0, w - 4);
    let prevSum = 0;
    for (let p = prevStart; p < w; p++) prevSum += rms[p];
    const prevAvg = w > prevStart ? prevSum / (w - prevStart) : cur;
    const surge = Math.max(0, cur - prevAvg);
    // Favor strong sustained energy + noticeable entry jump + earlier chorus over late outro
    const earlinessBonus = 1 - ((w - minWindow) / Math.max(1, maxWindow - minWindow)) * 0.16;
    const score = (cur / peakSustain) * 0.72 + (surge / peakSustain) * 0.45 * earlinessBonus;
    if (score > bestScore) {
      bestScore = score;
      bestWindow = w;
    }
  }

  // Step slightly before the peak onset (0.5s) for a natural musical phrase entrance
  const rawOffset = Math.max(0, bestWindow * windowSec - 0.5);
  return Math.round(rawOffset * 2) / 2;
}

export function detectAudioPeakStartOffset(buffer: AudioBuffer): number {
  if (!buffer || buffer.numberOfChannels === 0) return 0;
  const ch0 = buffer.getChannelData(0);
  if (buffer.numberOfChannels === 1) {
    return detectPeakStartOffsetFromSamples(ch0, buffer.sampleRate, buffer.duration);
  }
  const ch1 = buffer.getChannelData(1);
  // Down-mix stereo on the fly with stride 4 into compact mono buffer for fast scanning
  const mono = new Float32Array(Math.ceil(ch0.length / 4));
  for (let i = 0, j = 0; i < ch0.length; i += 4, j++) {
    mono[j] = (ch0[i] + ch1[i]) * 0.5;
  }
  return detectPeakStartOffsetFromSamples(mono, buffer.sampleRate / 4, buffer.duration);
}

export function getDefaultBpmForGenre(genre: MusicGenre): number {
  return MUSIC_GENRE_PROFILES[genre]?.defaultBpm ?? 90;
}

export function getBarDurationSec(genre: MusicGenre, bpm?: number): number {
  const profile = MUSIC_GENRE_PROFILES[genre] ?? MUSIC_GENRE_PROFILES.darkwave;
  const effectiveBpm = Math.max(40, bpm ?? profile.defaultBpm);
  return (60 / effectiveBpm) * profile.beatsPerBar;
}

// ---------------------------------------------------------------------------
// Harmony & Melodic Tables (9 Distinct Keys & Modes)
// ---------------------------------------------------------------------------

// 1. Darkwave — Authentic Jakuzi "Koca Bir Saçmalık" (Fantezi Müzik, 135 BPM)
// Real chord structure: Bb (1) -> C (1) -> Am (2) | Bb (1) -> C (1) -> Gm (2)
// Mid-register brooding analog synth-brass hook + straight driving 8th-note post-punk bass + chorus shimmer
interface DarkwaveBarSpec {
  bass: number;
  pickupBass?: number;
  pad: number[];
  arp: number[];
  lead: Array<{step: number; freq: number; durSteps: number; glideFrom?: number}>;
  fillBar?: boolean;
}

const DARKWAVE_BARS: DarkwaveBarSpec[] = [
  // Bar 1: Bb major — driving Bb1 root + brooding D4->F4->D4 mid-register hook
  {
    bass: 58.27, // Bb1
    pad: [116.54, 174.61, 233.08, 293.66], // Bb2, F3, Bb3, D4
    arp: [233.08, 293.66, 349.23, 293.66],
    lead: [
      {step: 0, freq: 293.66, durSteps: 3.0}, // D4
      {step: 3, freq: 349.23, durSteps: 2.0, glideFrom: 329.63}, // F4
      {step: 5, freq: 293.66, durSteps: 2.8}, // D4
    ],
  },
  // Bar 2: C major — rising tension C2 root + E4->G4->E4
  {
    bass: 65.41, // C2
    pad: [130.81, 196.0, 261.63, 329.63], // C3, G3, C4, E4
    arp: [261.63, 329.63, 392.0, 329.63],
    lead: [
      {step: 0, freq: 329.63, durSteps: 3.0}, // E4
      {step: 3, freq: 392.0, durSteps: 2.0, glideFrom: 349.23}, // G4
      {step: 5, freq: 329.63, durSteps: 2.8}, // E4
    ],
  },
  // Bar 3: A minor (Bar 1 of 2) — heavy post-punk A1 root + yearning C4->E4->C4->A3
  {
    bass: 55.0, // A1
    pad: [110.0, 164.81, 220.0, 261.63], // A2, E3, A3, C4
    arp: [220.0, 261.63, 329.63, 261.63],
    lead: [
      {step: 0, freq: 261.63, durSteps: 2.5}, // C4
      {step: 3, freq: 329.63, durSteps: 2.0}, // E4
      {step: 5, freq: 261.63, durSteps: 1.5}, // C4
      {step: 6.5, freq: 220.0, durSteps: 2.5}, // A3
    ],
  },
  // Bar 4: A minor (Bar 2 of 2) — lingering hypnotic Am hold + chorus answer & pickup to Bb
  {
    bass: 55.0, // A1
    pickupBass: 58.27, // step 7 pickup into Bb
    pad: [110.0, 164.81, 220.0, 329.63],
    arp: [329.63, 261.63, 220.0, 261.63],
    lead: [
      {step: 1, freq: 220.0, durSteps: 2.5}, // A3
      {step: 4, freq: 261.63, durSteps: 1.5}, // C4
      {step: 6, freq: 293.66, durSteps: 1.8}, // D4 lead-in
    ],
    fillBar: true,
  },
  // Bar 5: Bb major — chorus lift ("Çünkü ben, ne zaman bir şey istesem...")
  {
    bass: 58.27, // Bb1
    pad: [116.54, 174.61, 233.08, 293.66],
    arp: [233.08, 349.23, 293.66, 349.23],
    lead: [
      {step: 0, freq: 349.23, durSteps: 2.5}, // F4
      {step: 3, freq: 329.63, durSteps: 2.0}, // E4
      {step: 5, freq: 293.66, durSteps: 2.8}, // D4
    ],
  },
  // Bar 6: C major — rising melodic tension before the drop into Gm
  {
    bass: 65.41, // C2
    pad: [130.81, 196.0, 261.63, 329.63],
    arp: [261.63, 392.0, 329.63, 392.0],
    lead: [
      {step: 0, freq: 329.63, durSteps: 2.0}, // E4
      {step: 2, freq: 261.63, durSteps: 1.5}, // C4
      {step: 4, freq: 293.66, durSteps: 2.0}, // D4
      {step: 6, freq: 329.63, durSteps: 1.8}, // E4
    ],
  },
  // Bar 7: G minor (Bar 1 of 2) — iconic cynical darkwave drop ("koca bir saçmalık")
  {
    bass: 49.0, // G1
    pad: [98.0, 146.83, 196.0, 233.08], // G2, D3, G3, Bb3
    arp: [196.0, 233.08, 293.66, 233.08],
    lead: [
      {step: 0, freq: 293.66, durSteps: 2.5}, // D4
      {step: 3, freq: 233.08, durSteps: 2.0, glideFrom: 261.63}, // Bb3
      {step: 5, freq: 196.0, durSteps: 3.0}, // G3 deep resolution
    ],
  },
  // Bar 8: G minor (Bar 2 of 2) — haunting Gm sustain & turnaround back to Bb
  {
    bass: 49.0, // G1
    pickupBass: 55.0, // A1 passing pickup into Bb1
    pad: [98.0, 146.83, 196.0, 293.66],
    arp: [293.66, 233.08, 196.0, 233.08],
    lead: [
      {step: 1, freq: 233.08, durSteps: 2.0}, // Bb3
      {step: 3.5, freq: 293.66, durSteps: 2.0}, // D4
      {step: 6, freq: 233.08, durSteps: 1.8}, // Bb3
    ],
    fillBar: true,
  },
];

// 2. Lo-Fi Piano — Fmaj9–Dm9–Gm9–C13 (jazzy swung chord voicings)
const LOFI_JAZZ_BARS = [
  {bass: 87.31, walk: 98.0, chord: [174.61, 220.0, 261.63, 329.63, 392.0], lick: [523.25, 440.0, 392.0]},
  {bass: 73.42, walk: 82.41, chord: [146.83, 220.0, 261.63, 329.63, 349.23], lick: [440.0, 392.0, 349.23]},
  {bass: 98.0, walk: 87.31, chord: [196.0, 233.08, 293.66, 349.23, 440.0], lick: [587.33, 523.25, 440.0]},
  {bass: 65.41, walk: 73.42, chord: [196.0, 233.08, 293.66, 329.63, 440.0], lick: [493.88, 440.0, 392.0]},
];

// 3. Cello Drone — C Minor (Cm–Abmaj7–Fm9–G7sus4)
const CELLO_CHAMBER_BARS = [
  {drone: 65.41, celloLead: [196.0, 233.08, 261.63], harmony: [130.81, 155.56, 196.0], violin: 523.25},
  {drone: 51.91, celloLead: [207.65, 261.63, 233.08], harmony: [155.56, 207.65, 246.94], violin: 466.16},
  {drone: 87.31, celloLead: [174.61, 207.65, 261.63], harmony: [130.81, 174.61, 207.65], violin: 523.25},
  {drone: 98.0, celloLead: [196.0, 174.61, 146.83], harmony: [146.83, 196.0, 246.94], violin: 587.33},
];

// 4. Vinyl Guitar — E Major / C# Minor Dream Pop (E–C#m7–Aadd9–B6)
const DREAM_GUITAR_BARS = [
  {bass: 82.41, arp: [329.63, 415.3, 493.88, 659.25, 493.88, 415.3, 622.25, 493.88]},
  {bass: 69.3, arp: [277.18, 329.63, 415.3, 493.88, 415.3, 329.63, 493.88, 415.3]},
  {bass: 110.0, arp: [220.0, 329.63, 440.0, 493.88, 554.37, 493.88, 440.0, 329.63]},
  {bass: 123.47, arp: [246.94, 311.13, 369.99, 415.3, 493.88, 415.3, 369.99, 311.13]},
];

// 5. Ambient Pad — D Lydian (raised 4th G# gives luminous floating color)
const AMBIENT_LYDIAN_BARS = [
  {sub: 73.42, cloud: [146.83, 220.0, 293.66, 369.99, 415.3], bells: [587.33, 830.61]},
  {sub: 82.41, cloud: [164.81, 246.94, 329.63, 415.3, 493.88], bells: [659.25, 987.77]},
  {sub: 61.74, cloud: [123.47, 220.0, 293.66, 369.99, 440.0], bells: [739.99, 587.33]},
  {sub: 55.0, cloud: [110.0, 220.0, 277.18, 329.63, 415.3], bells: [659.25, 880.0]},
];

// 6. Rain Piano — Eb Major Nocturne (Ebmaj7–Cm9–Abmaj7–Bb6)
const RAIN_NOCTURNE_BARS = [
  {bass: 77.78, motif: [311.13, 392.0, 466.16, 587.33]},
  {bass: 65.41, motif: [261.63, 311.13, 392.0, 523.25]},
  {bass: 51.91, motif: [207.65, 261.63, 311.13, 392.0]},
  {bass: 58.27, motif: [233.08, 293.66, 349.23, 466.16]},
];

// 7. Ney Ambient — D Hicaz Makam (D–Eb–F#–G–A–Bb–C#–D) in 7/8 Aksak
const NEY_HICAZ_BARS = [
  {drone: 73.42, fifth: 110.0, phrase: [293.66, 311.13, 369.99, 392.0, 369.99]},
  {drone: 73.42, fifth: 110.0, phrase: [440.0, 466.16, 440.0, 392.0, 369.99]},
  {drone: 73.42, fifth: 110.0, phrase: [369.99, 392.0, 369.99, 311.13, 293.66]},
  {drone: 73.42, fifth: 110.0, phrase: [277.18, 293.66, 311.13, 369.99, 293.66]},
];

// 8. Noir Rhodes — Bb Minor 9 Late-Night Jazz (Bbm9–Gb9–Ebm9–F7#9)
const NOIR_RHODES_BARS = [
  {bass: 58.27, slideTo: 51.91, chord: [233.08, 277.18, 349.23, 415.3, 523.25], bellTop: [622.25, 523.25]},
  {bass: 46.25, slideTo: 51.91, chord: [185.0, 233.08, 277.18, 329.63, 415.3], bellTop: [554.37, 466.16]},
  {bass: 77.78, slideTo: 69.3, chord: [155.56, 233.08, 277.18, 349.23, 415.3], bellTop: [523.25, 466.16]},
  {bass: 87.31, slideTo: 58.27, chord: [174.61, 220.0, 261.63, 311.13, 415.3], bellTop: [466.16, 415.3]},
];

// 9. Fireplace Strings — G Major 3/4 Waltz (G–Em7–Cmaj9–D6)
const WALTZ_HEARTH_BARS = [
  {bass: 98.0, harp: [196.0, 246.94, 293.66, 392.0, 493.88, 392.0], viola: [196.0, 293.66, 392.0]},
  {bass: 82.41, harp: [164.81, 246.94, 293.66, 329.63, 493.88, 329.63], viola: [164.81, 246.94, 329.63]},
  {bass: 65.41, harp: [196.0, 246.94, 293.66, 329.63, 493.88, 392.0], viola: [196.0, 261.63, 329.63]},
  {bass: 73.42, harp: [146.83, 220.0, 293.66, 369.99, 440.0, 369.99], viola: [146.83, 220.0, 369.99]},
];

// ---------------------------------------------------------------------------
// Stereo & Deterministic Noise Utilities
// ---------------------------------------------------------------------------

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function connectWithPan(
  ctx: BaseAudioContext,
  node: AudioNode,
  dest: AudioNode,
  pan: number,
) {
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(Math.max(-0.95, Math.min(0.95, pan)), 0);
    node.connect(panner);
    panner.connect(dest);
  } else {
    node.connect(dest);
  }
}

function createNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec = 1.0,
  pink = false,
  seed = 1337,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const rand = createSeededRandom(seed);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = rand() * 2 - 1;
      if (pink) {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 1.4));
      } else {
        data[i] = white;
      }
    }
  }
  return buffer;
}

/**
 * Generates an algorithmic stereo 80s darkwave plate/hall impulse response
 * so drums, Juno pads, and synth hooks breathe inside a warm studio space.
 */
function createStudioReverbBuffer(
  ctx: BaseAudioContext,
  durationSec = 1.65,
  decay = 2.6,
  seed = 8087,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const rand = createSeededRandom(seed);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const white = rand() * 2 - 1;
      // Gentle dark analog plate damping
      lp = lp * 0.42 + white * 0.58;
      data[i] = lp * env * 0.65;
    }
  }
  return buffer;
}

// ---------------------------------------------------------------------------
// Dedicated Instrument Synthesizers (Distinct Timbre Per Genre)
// ---------------------------------------------------------------------------

// 1A. Darkwave 80s Punchy Kick, Gated Snare & Metallic Hat
function schedule80sKick(ctx: BaseAudioContext, dest: AudioNode, time: number, level = 0.65) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(165, time);
  osc.frequency.exponentialRampToValueAtTime(44, time + 0.09);

  gain.gain.setValueAtTime(level, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.23);
}

function scheduleGatedSnare(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
) {
  // Bright 80s gated reverb noise tail (flat hold then sudden gate close)
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(2200, time);
  filter.Q.setValueAtTime(0.75, time);

  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(0.32, time);
  nGain.gain.setValueAtTime(0.24, time + 0.12);
  nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);

  noise.connect(filter);
  filter.connect(nGain);
  nGain.connect(dest);
  noise.start(time);
  noise.stop(time + 0.18);

  const body = ctx.createOscillator();
  const bGain = ctx.createGain();
  body.type = 'triangle';
  body.frequency.setValueAtTime(215, time);
  body.frequency.exponentialRampToValueAtTime(120, time + 0.08);
  bGain.gain.setValueAtTime(0.26, time);
  bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
  body.connect(bGain);
  bGain.connect(dest);
  body.start(time);
  body.stop(time + 0.12);
}

function scheduleHiHat(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  accent = false,
  pan = 0.22,
) {
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(8200, time);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(accent ? 0.095 : 0.045, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + (accent ? 0.065 : 0.04));

  noise.connect(hp);
  hp.connect(gain);
  connectWithPan(ctx, gain, dest, pan);
  noise.start(time);
  noise.stop(time + 0.07);
}

function createTapeDriveCurve(amount = 18): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const k = Math.max(1, amount);
  const norm = Math.tanh(k * 0.14);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * k * 0.14) / norm;
  }
  return curve;
}

function scheduleMoogOctaveBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  duration: number,
  cutoff = 850,
  accent = false,
) {
  // Authentic SH-101 / Juno straight driving 8th-note post-punk synth bass (saw + tight sub square)
  const oscSaw = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  const oscMid = ctx.createOscillator();
  oscSaw.type = 'sawtooth';
  oscSub.type = 'square';
  oscMid.type = 'sawtooth';
  oscSaw.frequency.setValueAtTime(freq * 2, time); // punchy 110-130Hz chest grit
  oscSub.frequency.setValueAtTime(freq, time); // deep 49-65Hz sub anchor
  oscMid.frequency.setValueAtTime(freq * 2, time);
  oscMid.detune.setValueAtTime(7, time); // analog warmth

  const sawGain = ctx.createGain();
  sawGain.gain.setValueAtTime(0.68, time);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.56, time);
  const midGain = ctx.createGain();
  midGain.gain.setValueAtTime(0.45, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const envPeak = Math.min(1950, Math.max(580, cutoff * (accent ? 1.38 : 1.08)));
  filter.frequency.setValueAtTime(envPeak, time);
  filter.frequency.exponentialRampToValueAtTime(175, time + duration * 0.82);
  filter.Q.setValueAtTime(accent ? 4.4 : 3.2, time);

  const gain = ctx.createGain();
  const level = accent ? 0.29 : 0.22;
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(level, time + 0.006);
  gain.gain.setValueAtTime(level * 0.82, time + duration * 0.45);
  gain.gain.exponentialRampToValueAtTime(0.001, time + duration * 0.94);

  oscSaw.connect(sawGain);
  oscSub.connect(subGain);
  oscMid.connect(midGain);
  sawGain.connect(filter);
  subGain.connect(filter);
  midGain.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  oscSaw.start(time);
  oscSub.start(time);
  oscMid.start(time);
  oscSaw.stop(time + duration + 0.01);
  oscSub.stop(time + duration + 0.01);
  oscMid.stop(time + duration + 0.01);
}

function scheduleJunoPad(
  ctx: BaseAudioContext,
  dest: AudioNode,
  notes: number[],
  time: number,
  duration: number,
  cutoff: number,
) {
  const overlap = 0.18;
  const totalDur = duration + overlap;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.max(520, cutoff * 0.72), time);
  filter.frequency.linearRampToValueAtTime(Math.min(2200, cutoff * 1.15), time + duration * 0.5);
  filter.frequency.linearRampToValueAtTime(Math.max(480, cutoff * 0.68), time + totalDur);
  filter.Q.setValueAtTime(1.4, time);

  const chordGain = ctx.createGain();
  chordGain.gain.setValueAtTime(0.0001, time);
  chordGain.gain.linearRampToValueAtTime(0.095, time + 0.12);
  chordGain.gain.setValueAtTime(0.088, time + duration);
  chordGain.gain.linearRampToValueAtTime(0.0001, time + totalDur);

  filter.connect(chordGain);
  chordGain.connect(dest);

  notes.forEach((freq, idx) => {
    const pan = idx % 2 === 0 ? -0.52 : 0.52;
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'sawtooth';
    oscA.frequency.setValueAtTime(freq, time);
    oscB.frequency.setValueAtTime(freq, time);
    oscA.detune.setValueAtTime(-14, time);
    oscB.detune.setValueAtTime(14, time);

    // Classic Roland Juno chorus pitch sway
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.setValueAtTime(0.75 + idx * 0.12, time);
    lfoG.gain.setValueAtTime(freq * 0.0032, time);
    lfo.connect(lfoG);
    lfoG.connect(oscB.frequency);

    const vGain = ctx.createGain();
    vGain.gain.setValueAtTime(0.28, time);
    oscA.connect(vGain);
    oscB.connect(vGain);
    connectWithPan(ctx, vGain, filter, pan);
    lfo.start(time);
    oscA.start(time);
    oscB.start(time);
    lfo.stop(time + totalDur + 0.02);
    oscA.stop(time + totalDur + 0.02);
    oscB.stop(time + totalDur + 0.02);
  });
}

function scheduleColdwaveArpPluck(
  ctx: BaseAudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  freq: number,
  time: number,
  duration: number,
  pan: number,
) {
  // Shimmering post-punk chorus synth/guitar pluck underneath the vocal register
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq, time);
  osc1.detune.setValueAtTime(-10, time);
  osc2.detune.setValueAtTime(12, time);

  const bp = ctx.createBiquadFilter();
  bp.type = 'lowpass';
  bp.frequency.setValueAtTime(2200, time);
  bp.frequency.exponentialRampToValueAtTime(520, time + duration);
  bp.Q.setValueAtTime(1.8, time);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(0.068, time + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  osc1.connect(bp);
  osc2.connect(bp);
  bp.connect(env);
  connectWithPan(ctx, env, dryDest, pan);
  connectWithPan(ctx, env, wetDest, -pan * 0.8);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + duration + 0.03);
  osc2.stop(time + duration + 0.03);
}

function scheduleColdwaveLeadVoice(
  ctx: BaseAudioContext,
  dryDest: AudioNode,
  wetDest: AudioNode,
  freq: number,
  time: number,
  duration: number,
  cutoff: number,
  glideFrom?: number,
  delayTimeSec = 0.333,
) {
  const triggerTap = (tapTime: number, level: number, pan: number, useGlide: boolean) => {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'square';

    if (useGlide && glideFrom && glideFrom > 0) {
      oscA.frequency.setValueAtTime(glideFrom, tapTime);
      oscA.frequency.exponentialRampToValueAtTime(freq, tapTime + 0.065);
      oscB.frequency.setValueAtTime(glideFrom, tapTime);
      oscB.frequency.exponentialRampToValueAtTime(freq, tapTime + 0.065);
    } else {
      oscA.frequency.setValueAtTime(freq, tapTime);
      oscB.frequency.setValueAtTime(freq, tapTime);
    }
    oscA.detune.setValueAtTime(-12, tapTime);
    oscB.detune.setValueAtTime(12, tapTime);

    // Warm lo-fi tape vibrato (Fantezi Müzik cassette feel)
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.setValueAtTime(4.6, tapTime);
    vibG.gain.setValueAtTime(freq * 0.0055, tapTime);
    vib.connect(vibG);
    vibG.connect(oscA.frequency);
    vibG.connect(oscB.frequency);

    const gA = ctx.createGain();
    gA.gain.setValueAtTime(0.7, tapTime);
    const gB = ctx.createGain();
    gB.gain.setValueAtTime(0.38, tapTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2600, Math.max(920, cutoff * 1.85)), tapTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(540, cutoff * 0.78), tapTime + duration * 0.9);
    filter.Q.setValueAtTime(2.6, tapTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, tapTime);
    env.gain.linearRampToValueAtTime(level, tapTime + 0.032);
    env.gain.setValueAtTime(level * 0.85, tapTime + duration * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, tapTime + duration + 0.12);

    oscA.connect(gA);
    oscB.connect(gB);
    gA.connect(filter);
    gB.connect(filter);
    filter.connect(env);
    connectWithPan(ctx, env, dryDest, pan);
    connectWithPan(ctx, env, wetDest, -pan * 0.85);

    vib.start(tapTime);
    oscA.start(tapTime);
    oscB.start(tapTime);
    vib.stop(tapTime + duration + 0.14);
    oscA.stop(tapTime + duration + 0.14);
    oscB.stop(tapTime + duration + 0.14);
  };

  // Primary mid-register brooding voice + atmospheric dotted-eighth stereo tape echo
  triggerTap(time, 0.135, 0.12, true);
  triggerTap(time + delayTimeSec, 0.048, -0.42, false);
}

function scheduleColdwaveClap(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
) {
  // Iconic 80s multi-burst Roland handclap layered with snare
  const offsets = [0, 0.011, 0.022];
  offsets.forEach((off, idx) => {
    const n = ctx.createBufferSource();
    n.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, time + off);
    bp.Q.setValueAtTime(1.1, time + off);
    const g = ctx.createGain();
    g.gain.setValueAtTime(idx === 2 ? 0.18 : 0.11, time + off);
    g.gain.exponentialRampToValueAtTime(0.001, time + off + (idx === 2 ? 0.15 : 0.025));
    n.connect(bp);
    bp.connect(g);
    g.connect(dest);
    n.start(time + off);
    n.stop(time + off + 0.17);
  });
}

// 2A. Lo-Fi Tape-Warbled Jazz Piano & Dusty Boom-Bap Kit
function scheduleTapePianoNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  duration: number,
  level = 0.09,
  pan = 0,
) {
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  osc.type = 'triangle';
  harmonic.type = 'sine';
  osc.frequency.setValueAtTime(freq, time);
  harmonic.frequency.setValueAtTime(freq * 2, time);

  // Tape wow/flutter pitch LFO
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.setValueAtTime(2.1, time);
  lfoGain.gain.setValueAtTime(freq * 0.0045, time);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);
  lfoGain.connect(harmonic.frequency);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1150, time);
  filter.frequency.exponentialRampToValueAtTime(420, time + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(level, time + 0.02);
  gain.gain.exponentialRampToValueAtTime(level * 0.3, time + duration * 0.45);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  const hGain = ctx.createGain();
  hGain.gain.setValueAtTime(0.22, time);

  osc.connect(filter);
  harmonic.connect(hGain);
  hGain.connect(filter);
  filter.connect(gain);
  connectWithPan(ctx, gain, dest, pan);

  lfo.start(time);
  osc.start(time);
  harmonic.start(time);
  lfo.stop(time + duration + 0.05);
  osc.stop(time + duration + 0.05);
  harmonic.stop(time + duration + 0.05);
}

function scheduleDustyRim(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  level = 0.14,
  pan = -0.15,
) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(460, time);
  osc.frequency.exponentialRampToValueAtTime(240, time + 0.025);
  const oGain = ctx.createGain();
  oGain.gain.setValueAtTime(level, time);
  oGain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
  osc.connect(oGain);
  connectWithPan(ctx, oGain, dest, pan);
  osc.start(time);
  osc.stop(time + 0.04);

  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1650, time);
  bp.Q.setValueAtTime(1.6, time);
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(level * 0.65, time);
  nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.06);
  noise.connect(bp);
  bp.connect(nGain);
  connectWithPan(ctx, nGain, dest, pan);
  noise.start(time);
  noise.stop(time + 0.07);
}

function scheduleVinylCrackleBed(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  startTime: number,
  duration: number,
  seed: number,
) {
  const hiss = ctx.createBufferSource();
  hiss.buffer = noiseBuffer;
  hiss.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(3400, startTime);
  bp.Q.setValueAtTime(0.6, startTime);
  const hGain = ctx.createGain();
  hGain.gain.setValueAtTime(0.014, startTime);
  hiss.connect(bp);
  bp.connect(hGain);
  hGain.connect(dest);
  hiss.start(startTime);
  hiss.stop(startTime + duration + 0.05);

  const rand = createSeededRandom(seed);
  const clicks = Math.max(4, Math.floor(duration * 3.5));
  for (let i = 0; i < clicks; i++) {
    const t = startTime + rand() * duration;
    const pop = ctx.createOscillator();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(2200 + rand() * 3500, t);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.018 + rand() * 0.02, t);
    pGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.006);
    pop.connect(pGain);
    connectWithPan(ctx, pGain, dest, (rand() - 0.5) * 1.1);
    pop.start(t);
    pop.stop(t + 0.008);
  }
}

// 3A. Bowed Formant Cello with Delayed Vibrato
function scheduleBowedStringVoice(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  duration: number,
  level = 0.14,
  pan = 0,
  isSoloCello = false,
) {
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  oscA.type = 'sawtooth';
  oscB.type = 'sawtooth';
  oscA.frequency.setValueAtTime(freq, time);
  oscB.frequency.setValueAtTime(freq, time);
  oscA.detune.setValueAtTime(-5, time);
  oscB.detune.setValueAtTime(6, time);

  // Expressive delayed vibrato (enters after bow stabilizes)
  const vibLfo = ctx.createOscillator();
  const vibDepth = ctx.createGain();
  vibLfo.frequency.setValueAtTime(isSoloCello ? 5.2 : 4.6, time);
  vibDepth.gain.setValueAtTime(0.01, time);
  vibDepth.gain.linearRampToValueAtTime(
    freq * (isSoloCello ? 0.011 : 0.006),
    time + Math.min(0.65, duration * 0.35),
  );
  vibLfo.connect(vibDepth);
  vibDepth.connect(oscA.frequency);
  vibDepth.connect(oscB.frequency);

  // Wooden cello body formant filters (280 Hz & 640 Hz resonances)
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(isSoloCello ? 1180 : 880, time);

  const bodyPeak = ctx.createBiquadFilter();
  bodyPeak.type = 'peaking';
  bodyPeak.frequency.setValueAtTime(isSoloCello ? 310 : 540, time);
  bodyPeak.Q.setValueAtTime(2.2, time);
  bodyPeak.gain.setValueAtTime(5.5, time);

  const gain = ctx.createGain();
  const attack = Math.min(0.45, duration * 0.28);
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(level, time + attack);
  gain.gain.setValueAtTime(level * 0.92, time + duration * 0.78);
  gain.gain.linearRampToValueAtTime(0.0001, time + duration + 0.25);

  oscA.connect(lp);
  oscB.connect(lp);
  lp.connect(bodyPeak);
  bodyPeak.connect(gain);
  connectWithPan(ctx, gain, dest, pan);

  vibLfo.start(time);
  oscA.start(time);
  oscB.start(time);
  vibLfo.stop(time + duration + 0.3);
  oscA.stop(time + duration + 0.3);
  oscB.stop(time + duration + 0.3);
}

// 4A. Dream Pop Plucked Electric Guitar + Stereo Ping-Pong Delay
function scheduleChorusGuitarPluck(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  freq: number,
  time: number,
  duration: number,
  delayTimeSec: number,
  pan: number,
) {
  const scheduleSingleTap = (tapTime: number, tapLevel: number, tapPan: number) => {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, tapTime);
    osc2.frequency.setValueAtTime(freq, tapTime);
    osc2.detune.setValueAtTime(14, tapTime); // lush 80s chorus shimmer

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(3600, freq * 3.1), tapTime);
    filter.Q.setValueAtTime(0.9, tapTime);

    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.75, tapTime);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, tapTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, tapTime);
    env.gain.linearRampToValueAtTime(tapLevel, tapTime + 0.009);
    env.gain.exponentialRampToValueAtTime(0.0001, tapTime + duration);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);
    filter.connect(env);
    connectWithPan(ctx, env, dest, tapPan);

    osc1.start(tapTime);
    osc2.start(tapTime);
    osc1.stop(tapTime + duration + 0.04);
    osc2.stop(tapTime + duration + 0.04);
  };

  // Pick attack transient on the dry note only
  const pick = ctx.createBufferSource();
  pick.buffer = noiseBuffer;
  const pickFilter = ctx.createBiquadFilter();
  pickFilter.type = 'bandpass';
  pickFilter.frequency.setValueAtTime(2800, time);
  const pickGain = ctx.createGain();
  pickGain.gain.setValueAtTime(0.045, time);
  pickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);
  pick.connect(pickFilter);
  pickFilter.connect(pickGain);
  connectWithPan(ctx, pickGain, dest, pan);
  pick.start(time);
  pick.stop(time + 0.02);

  // Dry + 2 stereo ping-pong dotted-eighth echoes
  scheduleSingleTap(time, 0.13, pan);
  scheduleSingleTap(time + delayTimeSec, 0.055, -pan * 0.9);
  scheduleSingleTap(time + delayTimeSec * 2, 0.024, pan * 0.8);
}

function scheduleShaker(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  accent: boolean,
) {
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(6200, time);
  bp.Q.setValueAtTime(1.8, time);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(accent ? 0.055 : 0.025, time + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);
  n.connect(bp);
  bp.connect(g);
  connectWithPan(ctx, g, dest, 0.35);
  n.start(time);
  n.stop(time + 0.07);
}

// 5A. Ethereal Additive Cloud & Inharmonic FM Crystal Glass Bell
function scheduleLydianCloud(
  ctx: BaseAudioContext,
  dest: AudioNode,
  notes: number[],
  time: number,
  duration: number,
) {
  const overlap = 0.9;
  const totalDur = duration + overlap;
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const drift = ctx.createOscillator();
    const driftGain = ctx.createGain();
    drift.frequency.setValueAtTime(0.18 + idx * 0.07, time);
    driftGain.gain.setValueAtTime(freq * 0.003, time);
    drift.connect(driftGain);
    driftGain.connect(osc.frequency);

    const g = ctx.createGain();
    const peak = idx === 0 ? 0.07 : 0.048;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(peak, time + duration * 0.45);
    g.gain.linearRampToValueAtTime(peak * 0.8, time + duration);
    g.gain.linearRampToValueAtTime(0.0001, time + totalDur);

    osc.connect(g);
    const pan = -0.65 + (idx / Math.max(1, notes.length - 1)) * 1.3;
    connectWithPan(ctx, g, dest, pan);

    drift.start(time);
    osc.start(time);
    drift.stop(time + totalDur + 0.05);
    osc.stop(time + totalDur + 0.05);
  });
}

function scheduleFmGlassBell(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  duration: number,
  pan: number,
) {
  // Classic DX-style inharmonic bell ratio 1 : 2.756
  const carrier = ctx.createOscillator();
  const mod = ctx.createOscillator();
  carrier.type = 'sine';
  mod.type = 'sine';
  carrier.frequency.setValueAtTime(freq, time);
  mod.frequency.setValueAtTime(freq * 2.756, time);

  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(freq * 1.6, time);
  modGain.gain.exponentialRampToValueAtTime(1.0, time + duration * 0.55);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(0.07, time + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  mod.connect(modGain);
  modGain.connect(carrier.frequency);
  carrier.connect(env);
  connectWithPan(ctx, env, dest, pan);

  mod.start(time);
  carrier.start(time);
  mod.stop(time + duration + 0.05);
  carrier.stop(time + duration + 0.05);
}

// 6A. Rain Bed + Raindrops + Intimate Felt Nocturne Piano (with hammer thump)
function scheduleRainAtmosphere(
  ctx: BaseAudioContext,
  dest: AudioNode,
  pinkNoiseBuffer: AudioBuffer,
  startTime: number,
  duration: number,
  seed: number,
) {
  const rain = ctx.createBufferSource();
  rain.buffer = pinkNoiseBuffer;
  rain.loop = true;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(750, startTime);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(4800, startTime);

  const rGain = ctx.createGain();
  rGain.gain.setValueAtTime(0.085, startTime);

  rain.connect(hp);
  hp.connect(lp);
  lp.connect(rGain);
  rGain.connect(dest);
  rain.start(startTime);
  rain.stop(startTime + duration + 0.05);

  // Subtle stereo raindrop pings
  const rand = createSeededRandom(seed);
  const drops = Math.max(5, Math.floor(duration * 2.4));
  for (let i = 0; i < drops; i++) {
    const t = startTime + rand() * duration;
    const dropOsc = ctx.createOscillator();
    dropOsc.type = 'sine';
    const base = 1300 + rand() * 1600;
    dropOsc.frequency.setValueAtTime(base, t);
    dropOsc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.04);
    const dGain = ctx.createGain();
    dGain.gain.setValueAtTime(0.0001, t);
    dGain.gain.linearRampToValueAtTime(0.012 + rand() * 0.012, t + 0.005);
    dGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    dropOsc.connect(dGain);
    connectWithPan(ctx, dGain, dest, (rand() - 0.5) * 1.5);
    dropOsc.start(t);
    dropOsc.stop(t + 0.06);
  }
}

function scheduleFeltNocturneNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  freq: number,
  time: number,
  duration: number,
  level = 0.14,
  pan = 0,
) {
  // Soft wool felt hammer thump
  const thump = ctx.createBufferSource();
  thump.buffer = noiseBuffer;
  const thumpLp = ctx.createBiquadFilter();
  thumpLp.type = 'lowpass';
  thumpLp.frequency.setValueAtTime(420, time);
  const thumpGain = ctx.createGain();
  thumpGain.gain.setValueAtTime(level * 0.25, time);
  thumpGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);
  thump.connect(thumpLp);
  thumpLp.connect(thumpGain);
  connectWithPan(ctx, thumpGain, dest, pan);
  thump.start(time);
  thump.stop(time + 0.03);

  const fund = ctx.createOscillator();
  const over = ctx.createOscillator();
  fund.type = 'sine';
  over.type = 'triangle';
  fund.frequency.setValueAtTime(freq, time);
  over.frequency.setValueAtTime(freq * 2, time);

  const overGain = ctx.createGain();
  overGain.gain.setValueAtTime(0.14, time);
  overGain.gain.exponentialRampToValueAtTime(0.01, time + duration * 0.3);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(level, time + 0.016);
  env.gain.exponentialRampToValueAtTime(level * 0.35, time + duration * 0.38);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  fund.connect(env);
  over.connect(overGain);
  overGain.connect(env);
  connectWithPan(ctx, env, dest, pan);

  fund.start(time);
  over.start(time);
  fund.stop(time + duration + 0.06);
  over.stop(time + duration + 0.06);
}

// 7A. Anatolian Sufi Ney (Glissando + Breath Noise) + Tanbur Drone + 7/8 Bendir
function scheduleNeyPhraseNote(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  fromFreq: number,
  toFreq: number,
  time: number,
  duration: number,
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sine';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(fromFreq, time);
  osc1.frequency.exponentialRampToValueAtTime(toFreq, time + Math.min(0.14, duration * 0.25));
  osc2.frequency.setValueAtTime(fromFreq * 2, time);
  osc2.frequency.exponentialRampToValueAtTime(toFreq * 2, time + Math.min(0.14, duration * 0.25));

  const vib = ctx.createOscillator();
  const vibG = ctx.createGain();
  vib.frequency.setValueAtTime(4.9, time);
  vibG.gain.setValueAtTime(0.01, time);
  vibG.gain.linearRampToValueAtTime(toFreq * 0.013, time + duration * 0.45);
  vib.connect(vibG);
  vibG.connect(osc1.frequency);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.12, time);

  const toneEnv = ctx.createGain();
  toneEnv.gain.setValueAtTime(0.0001, time);
  toneEnv.gain.linearRampToValueAtTime(0.15, time + Math.min(0.24, duration * 0.32));
  toneEnv.gain.setValueAtTime(0.13, time + duration * 0.72);
  toneEnv.gain.linearRampToValueAtTime(0.0001, time + duration + 0.08);

  osc1.connect(toneEnv);
  osc2.connect(g2);
  g2.connect(toneEnv);
  connectWithPan(ctx, toneEnv, dest, -0.18);

  // Reed breath airflow layer centered on the note's frequency band
  const breath = ctx.createBufferSource();
  breath.buffer = noiseBuffer;
  breath.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(toFreq * 3.2, time);
  bp.Q.setValueAtTime(4.5, time);
  const bEnv = ctx.createGain();
  bEnv.gain.setValueAtTime(0.0001, time);
  bEnv.gain.linearRampToValueAtTime(0.06, time + 0.16);
  bEnv.gain.linearRampToValueAtTime(0.0001, time + duration + 0.05);
  breath.connect(bp);
  bp.connect(bEnv);
  connectWithPan(ctx, bEnv, dest, -0.18);

  vib.start(time);
  osc1.start(time);
  osc2.start(time);
  breath.start(time);
  vib.stop(time + duration + 0.1);
  osc1.stop(time + duration + 0.1);
  osc2.stop(time + duration + 0.1);
  breath.stop(time + duration + 0.1);
}

function scheduleBendirStroke(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  kind: 'dum' | 'tek',
) {
  if (kind === 'dum') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(76, time + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.28);
    osc.connect(g);
    connectWithPan(ctx, g, dest, 0.25);
    osc.start(time);
    osc.stop(time + 0.3);
  } else {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, time);
    osc.frequency.exponentialRampToValueAtTime(210, time + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
    osc.connect(g);
    connectWithPan(ctx, g, dest, 0.32);
    osc.start(time);
    osc.stop(time + 0.08);

    const n = ctx.createBufferSource();
    n.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, time);
    bp.Q.setValueAtTime(2.0, time);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.09, time);
    ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);
    n.connect(bp);
    bp.connect(ng);
    connectWithPan(ctx, ng, dest, 0.32);
    n.start(time);
    n.stop(time + 0.06);
  }
}

// 8A. Authentic FM Fender Rhodes (14:1 Bell Tine + Stereo Tremolo) & Jazz Ride
function scheduleFmRhodesChord(
  ctx: BaseAudioContext,
  dest: AudioNode,
  notes: number[],
  time: number,
  duration: number,
) {
  const tremoloLfo = ctx.createOscillator();
  tremoloLfo.frequency.setValueAtTime(3.6, time);
  const tremDepth = ctx.createGain();
  tremDepth.gain.setValueAtTime(0.22, time);

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.85, time);
  tremoloLfo.connect(tremDepth);
  tremDepth.connect(master.gain);

  let outputNode: AudioNode = master;
  if (typeof ctx.createStereoPanner === 'function') {
    const autoPan = ctx.createStereoPanner();
    const panDepth = ctx.createGain();
    panDepth.gain.setValueAtTime(0.45, time);
    tremoloLfo.connect(panDepth);
    panDepth.connect(autoPan.pan);
    master.connect(autoPan);
    autoPan.connect(dest);
    outputNode = master;
  } else {
    master.connect(dest);
  }

  tremoloLfo.start(time);
  tremoloLfo.stop(time + duration + 0.15);

  notes.forEach((freq, idx) => {
    const noteStart = time + idx * 0.022; // gentle jazz roll
    const carrier = ctx.createOscillator();
    const tineMod = ctx.createOscillator();
    carrier.type = 'sine';
    tineMod.type = 'sine';
    carrier.frequency.setValueAtTime(freq, noteStart);
    tineMod.frequency.setValueAtTime(freq * 14, noteStart); // Rhodes metallic bell tine!

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 2.1, noteStart);
    modGain.gain.exponentialRampToValueAtTime(0.5, noteStart + 0.065);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, noteStart);
    env.gain.linearRampToValueAtTime(0.085, noteStart + 0.008);
    env.gain.exponentialRampToValueAtTime(0.04, noteStart + duration * 0.4);
    env.gain.exponentialRampToValueAtTime(0.0001, noteStart + duration);

    tineMod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(outputNode);

    tineMod.start(noteStart);
    carrier.start(noteStart);
    tineMod.stop(noteStart + duration + 0.05);
    carrier.stop(noteStart + duration + 0.05);
  });
}

function scheduleBrushedJazzRide(
  ctx: BaseAudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  time: number,
  accent: boolean,
) {
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(accent ? 7400 : 6100, time);
  bp.Q.setValueAtTime(2.6, time);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(accent ? 0.068 : 0.032, time + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, time + (accent ? 0.22 : 0.11));
  n.connect(bp);
  bp.connect(g);
  connectWithPan(ctx, g, dest, 0.42);
  n.start(time);
  n.stop(time + 0.24);
}

// 9A. Hearthside Fireplace Crackle + Acoustic Harp Waltz Pluck
function scheduleHearthAtmosphere(
  ctx: BaseAudioContext,
  dest: AudioNode,
  pinkNoiseBuffer: AudioBuffer,
  startTime: number,
  duration: number,
  seed: number,
) {
  const rumble = ctx.createBufferSource();
  rumble.buffer = pinkNoiseBuffer;
  rumble.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(220, startTime);
  const rGain = ctx.createGain();
  rGain.gain.setValueAtTime(0.08, startTime);
  rumble.connect(lp);
  lp.connect(rGain);
  rGain.connect(dest);
  rumble.start(startTime);
  rumble.stop(startTime + duration + 0.05);

  // Crisp wooden ember crackles
  const rand = createSeededRandom(seed);
  const crackles = Math.max(6, Math.floor(duration * 4.2));
  for (let i = 0; i < crackles; i++) {
    const t = startTime + rand() * duration;
    const pop = ctx.createBufferSource();
    pop.buffer = pinkNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400 + rand() * 3400, t);
    bp.Q.setValueAtTime(3.2, t);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.08 + rand() * 0.12, t);
    pGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.012 + rand() * 0.014);
    pop.connect(bp);
    bp.connect(pGain);
    connectWithPan(ctx, pGain, dest, (rand() - 0.5) * 1.2);
    pop.start(t);
    pop.stop(t + 0.032);
  }
}

function scheduleHarpPluck(
  ctx: BaseAudioContext,
  dest: AudioNode,
  freq: number,
  time: number,
  duration: number,
  level = 0.11,
  pan = 0,
) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc2.type = 'sine';
  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq * 2, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(freq * 5, time);
  lp.frequency.exponentialRampToValueAtTime(freq * 1.5, time + duration * 0.6);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.28, time);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(level, time + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  osc1.connect(lp);
  osc2.connect(g2);
  g2.connect(lp);
  lp.connect(env);
  connectWithPan(ctx, env, dest, pan);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + duration + 0.04);
  osc2.stop(time + duration + 0.04);
}

// Smooth Sub / Fretless Bass
function scheduleSubGlideBass(
  ctx: BaseAudioContext,
  dest: AudioNode,
  fromFreq: number,
  toFreq: number,
  time: number,
  duration: number,
  level = 0.24,
) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(fromFreq, time);
  if (toFreq !== fromFreq) {
    osc.frequency.setValueAtTime(fromFreq, time + duration * 0.72);
    osc.frequency.exponentialRampToValueAtTime(toFreq, time + duration * 0.96);
  }
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(level, time + 0.04);
  gain.gain.setValueAtTime(level * 0.85, time + duration * 0.75);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + duration + 0.04);
}

// ---------------------------------------------------------------------------
// Main Multi-Genre Bar Scheduler
// ---------------------------------------------------------------------------

export function scheduleDarkwaveBars(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  barCount: number,
  options: DarkwaveSynthOptions = {},
): number {
  const genre: MusicGenre = options.genre ?? 'darkwave';
  const profile = MUSIC_GENRE_PROFILES[genre] ?? MUSIC_GENRE_PROFILES.darkwave;
  const bpm = options.bpm ?? profile.defaultBpm;
  const filterCutoff = options.filterCutoff ?? 980;
  const includeDrums = options.includeDrums ?? profile.hasDrumsByDefault;

  const beatSec = 60 / bpm;
  const eighthSec = beatSec / 2;
  const barSec = beatSec * profile.beatsPerBar;
  const totalSec = barCount * barSec;

  const whiteNoise = createNoiseBuffer(ctx, 1.0, false, 101 + genre.length * 17);
  const pinkNoise = createNoiseBuffer(ctx, 2.0, true, 509 + genre.length * 31);

  // Continuous stereo atmospheres for genres that rely on organic soundscapes
  if (genre === 'rain_piano') {
    scheduleRainAtmosphere(ctx, destination, pinkNoise, startTime, totalSec, 4401);
  } else if (genre === 'fireplace_strings') {
    scheduleHearthAtmosphere(ctx, destination, pinkNoise, startTime, totalSec, 7703);
  } else if (genre === 'lofi_piano') {
    scheduleVinylCrackleBed(ctx, destination, whiteNoise, startTime, totalSec, 2207);
  }

  // Dedicated analog cassette tape saturation + warm EQ + dark plate reverb bus for Jakuzi Darkwave
  let darkwaveDryDest: AudioNode = destination;
  let darkwaveWetDest: AudioNode = destination;
  if (genre === 'darkwave') {
    let busHead: AudioNode = destination;

    const busComp =
      typeof ctx.createDynamicsCompressor === 'function'
        ? ctx.createDynamicsCompressor()
        : null;
    if (busComp) {
      busComp.threshold.setValueAtTime(-15, startTime);
      busComp.knee.setValueAtTime(14, startTime);
      busComp.ratio.setValueAtTime(3.6, startTime);
      busComp.attack.setValueAtTime(0.006, startTime);
      busComp.release.setValueAtTime(0.16, startTime);
      busComp.connect(busHead);
      busHead = busComp;
    }

    // Tape warmth: gentle high rolloff + low-end chest boost + soft analog clipping
    const tapeRollOff = ctx.createBiquadFilter();
    tapeRollOff.type = 'lowpass';
    tapeRollOff.frequency.setValueAtTime(6400, startTime);
    tapeRollOff.Q.setValueAtTime(0.7, startTime);
    tapeRollOff.connect(busHead);
    busHead = tapeRollOff;

    const warmLow = ctx.createBiquadFilter();
    warmLow.type = 'lowshelf';
    warmLow.frequency.setValueAtTime(105, startTime);
    warmLow.gain.setValueAtTime(2.6, startTime);
    warmLow.connect(busHead);
    busHead = warmLow;

    if (typeof ctx.createWaveShaper === 'function') {
      const shaper = ctx.createWaveShaper();
      shaper.curve = createTapeDriveCurve(16);
      shaper.oversample = '2x';
      shaper.connect(busHead);
      busHead = shaper;
    }

    darkwaveDryDest = busHead;

    if (typeof ctx.createConvolver === 'function') {
      const convolver = ctx.createConvolver();
      convolver.buffer = createStudioReverbBuffer(ctx, 1.9, 2.3, 8089);
      const wetLp = ctx.createBiquadFilter();
      wetLp.type = 'lowpass';
      wetLp.frequency.setValueAtTime(3600, startTime);
      const wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(0.4, startTime);
      convolver.connect(wetLp);
      wetLp.connect(wetGain);
      wetGain.connect(darkwaveDryDest);
      darkwaveWetDest = convolver;
    } else {
      darkwaveWetDest = darkwaveDryDest;
    }
  }

  for (let bar = 0; bar < barCount; bar++) {
    const barStart = startTime + bar * barSec;
    const idx = bar % 4;

    if (genre === 'darkwave') {
      const data = DARKWAVE_BARS[bar % DARKWAVE_BARS.length];
      const dottedEighthSec = eighthSec * 1.5;

      // Lush stereo Juno-106 chorus chords (dry + dark plate reverb wash)
      scheduleJunoPad(ctx, darkwaveDryDest, data.pad, barStart, barSec, filterCutoff * 0.95);
      scheduleJunoPad(ctx, darkwaveWetDest, data.pad, barStart, barSec, filterCutoff * 0.85);

      // Authentic Jakuzi straight driving 8th-note post-punk synth bass (Bb -> C -> Am -> Am | Bb -> C -> Gm -> Gm)
      for (let step = 0; step < 8; step++) {
        const stepTime = barStart + step * eighthSec;
        const bassFreq =
          step === 7 && data.pickupBass ? data.pickupBass : data.bass;
        const accent = step === 0 || step === 4 || step === 7;
        scheduleMoogOctaveBass(
          ctx,
          darkwaveDryDest,
          bassFreq,
          stepTime,
          eighthSec * 0.92,
          Math.max(760, filterCutoff * 1.15),
          accent,
        );
      }

      // Shimmering post-punk chorus arpeggio pulse on quarter beats
      data.arp.forEach((arpFreq, ai) => {
        scheduleColdwaveArpPluck(
          ctx,
          darkwaveDryDest,
          darkwaveWetDest,
          arpFreq,
          barStart + ai * beatSec + eighthSec * 0.5,
          beatSec * 0.85,
          ai % 2 === 0 ? -0.36 : 0.36,
        );
      });

      // Brooding mid-register analog synth-brass hook with stereo dotted-8th tape delay
      for (const note of data.lead) {
        scheduleColdwaveLeadVoice(
          ctx,
          darkwaveDryDest,
          darkwaveWetDest,
          note.freq,
          barStart + note.step * eighthSec,
          note.durSteps * eighthSec,
          filterCutoff,
          note.glideFrom,
          dottedEighthSec,
        );
      }

      if (includeDrums) {
        // Mechanical LinnDrum / TR-707 135 BPM coldwave drum groove
        schedule80sKick(ctx, darkwaveDryDest, barStart, 0.78);
        schedule80sKick(ctx, darkwaveDryDest, barStart + beatSec, 0.62);
        schedule80sKick(ctx, darkwaveDryDest, barStart + beatSec * 2, 0.76);
        schedule80sKick(ctx, darkwaveDryDest, barStart + beatSec * 3, 0.64);
        if (data.fillBar) {
          schedule80sKick(ctx, darkwaveDryDest, barStart + beatSec * 3.5, 0.52);
        }

        // Thick gated-reverb LinnDrum snare + dark plate handclap on 2 & 4
        scheduleGatedSnare(ctx, darkwaveDryDest, whiteNoise, barStart + beatSec);
        scheduleGatedSnare(ctx, darkwaveWetDest, whiteNoise, barStart + beatSec);
        scheduleColdwaveClap(ctx, darkwaveWetDest, whiteNoise, barStart + beatSec);

        scheduleGatedSnare(ctx, darkwaveDryDest, whiteNoise, barStart + beatSec * 3);
        scheduleGatedSnare(ctx, darkwaveWetDest, whiteNoise, barStart + beatSec * 3);
        scheduleColdwaveClap(ctx, darkwaveWetDest, whiteNoise, barStart + beatSec * 3);

        // Tight mechanical 8th-note hi-hats with open breath on the upbeat of 4
        for (let h = 0; h < 8; h++) {
          scheduleHiHat(
            ctx,
            darkwaveDryDest,
            whiteNoise,
            barStart + h * eighthSec,
            h === 7 || h % 2 === 1,
            h % 2 === 0 ? 0.2 : -0.16,
          );
        }
      }
      continue;
    }

    if (genre === 'lofi_piano') {
      const data = LOFI_JAZZ_BARS[idx];
      const swingOffset = beatSec * (profile.swing - 0.5);

      // Rolled jazzy 9th/13th chord on beat 1 & swung upbeat of beat 2
      data.chord.forEach((n, ni) => {
        scheduleTapePianoNote(
          ctx,
          destination,
          n,
          barStart + ni * 0.032,
          beatSec * 2.2,
          0.075,
          -0.28 + ni * 0.14,
        );
      });
      data.chord.slice(1).forEach((n, ni) => {
        scheduleTapePianoNote(
          ctx,
          destination,
          n,
          barStart + beatSec * 2.5 + swingOffset + ni * 0.025,
          beatSec * 1.45,
          0.06,
          0.22 - ni * 0.12,
        );
      });

      // Sparse top jazz piano lick
      scheduleTapePianoNote(ctx, destination, data.lick[0], barStart + beatSec * 1.5 + swingOffset, beatSec * 0.85, 0.085, 0.3);
      scheduleTapePianoNote(ctx, destination, data.lick[1], barStart + beatSec * 3.0, beatSec * 0.7, 0.075, 0.18);
      if (bar % 2 === 1) {
        scheduleTapePianoNote(ctx, destination, data.lick[2], barStart + beatSec * 3.5 + swingOffset, beatSec * 0.65, 0.065, -0.2);
      }

      // Warm walking muted bass
      scheduleSubGlideBass(ctx, destination, data.bass, data.bass, barStart, beatSec * 2.4, 0.22);
      scheduleSubGlideBass(ctx, destination, data.walk, data.walk, barStart + beatSec * 2.5 + swingOffset, beatSec * 1.35, 0.18);

      if (includeDrums) {
        schedule80sKick(ctx, destination, barStart, 0.42);
        schedule80sKick(ctx, destination, barStart + beatSec * 2.5 + swingOffset, 0.34);
        scheduleDustyRim(ctx, destination, whiteNoise, barStart + beatSec, 0.14, -0.18);
        scheduleDustyRim(ctx, destination, whiteNoise, barStart + beatSec * 3, 0.15, -0.12);
        for (let b = 0; b < 4; b++) {
          scheduleHiHat(ctx, destination, whiteNoise, barStart + b * beatSec, false, 0.25);
          scheduleHiHat(ctx, destination, whiteNoise, barStart + b * beatSec + beatSec * profile.swing, b % 2 === 1, 0.25);
        }
      }
      continue;
    }

    if (genre === 'cello_drone') {
      const data = CELLO_CHAMBER_BARS[idx];
      // Deep contrabass drone
      scheduleBowedStringVoice(ctx, destination, data.drone, barStart, barSec, 0.17, 0, false);

      // Stereo chamber viola/cello harmony
      data.harmony.forEach((n, ni) => {
        scheduleBowedStringVoice(
          ctx,
          destination,
          n,
          barStart + 0.08,
          barSec * 0.96,
          0.075,
          ni === 0 ? -0.5 : ni === 1 ? 0.5 : 0.15,
          false,
        );
      });

      // Expressive solo cello melody with delayed vibrato
      scheduleBowedStringVoice(ctx, destination, data.celloLead[0], barStart, beatSec * 1.8, 0.14, -0.24, true);
      scheduleBowedStringVoice(ctx, destination, data.celloLead[1], barStart + beatSec * 1.75, beatSec * 1.25, 0.13, -0.22, true);
      scheduleBowedStringVoice(ctx, destination, data.celloLead[2], barStart + beatSec * 2.9, beatSec * 1.15, 0.125, -0.2, true);

      // High shimmering violin harmonic on alternating bars
      if (bar % 2 === 1) {
        scheduleBowedStringVoice(ctx, destination, data.violin, barStart + beatSec * 1.2, beatSec * 2.6, 0.05, 0.55, true);
      }
      continue;
    }

    if (genre === 'vinyl_guitar') {
      const data = DREAM_GUITAR_BARS[idx];
      const dottedEighth = eighthSec * 1.5;

      // Plucked stereo chorus electric guitar with ping-pong delay
      for (let step = 0; step < 8; step++) {
        const noteTime = barStart + step * eighthSec;
        const pan = step % 2 === 0 ? -0.52 : 0.52;
        scheduleChorusGuitarPluck(
          ctx,
          destination,
          whiteNoise,
          data.arp[step],
          noteTime,
          beatSec * 0.95,
          dottedEighth,
          pan,
        );
      }

      // Warm melodic fretless bass
      scheduleSubGlideBass(ctx, destination, data.bass, data.bass * 1.122, barStart, beatSec * 2.0, 0.24);
      scheduleSubGlideBass(ctx, destination, data.bass * 1.122, data.bass, barStart + beatSec * 2.0, beatSec * 1.9, 0.21);

      if (includeDrums) {
        schedule80sKick(ctx, destination, barStart, 0.36);
        schedule80sKick(ctx, destination, barStart + beatSec * 2.5, 0.28);
        scheduleDustyRim(ctx, destination, whiteNoise, barStart + beatSec, 0.11, -0.25);
        scheduleDustyRim(ctx, destination, whiteNoise, barStart + beatSec * 3, 0.12, -0.25);
        for (let s = 0; s < 8; s++) {
          scheduleShaker(ctx, destination, whiteNoise, barStart + s * eighthSec, s % 2 === 0);
        }
      }
      continue;
    }

    if (genre === 'ambient_pad') {
      const data = AMBIENT_LYDIAN_BARS[idx];
      scheduleLydianCloud(ctx, destination, data.cloud, barStart, barSec);
      scheduleSubGlideBass(ctx, destination, data.sub, data.sub, barStart, barSec, 0.18);
      // Crystalline inharmonic FM glass bells drifting wide left/right
      scheduleFmGlassBell(ctx, destination, data.bells[0], barStart + beatSec * 0.6, beatSec * 3.1, -0.62);
      scheduleFmGlassBell(ctx, destination, data.bells[1], barStart + beatSec * 2.45, beatSec * 2.6, 0.64);
      continue;
    }

    if (genre === 'rain_piano') {
      const data = RAIN_NOCTURNE_BARS[idx];
      // Sparse minimalist nocturne felt piano (breathing space between notes)
      scheduleFeltNocturneNote(ctx, destination, whiteNoise, data.bass, barStart, barSec * 1.05, 0.15, -0.25);
      scheduleFeltNocturneNote(ctx, destination, whiteNoise, data.motif[0], barStart + beatSec * 0.5, beatSec * 2.4, 0.12, -0.1);
      scheduleFeltNocturneNote(ctx, destination, whiteNoise, data.motif[1], barStart + beatSec * 1.5, beatSec * 2.2, 0.11, 0.14);
      scheduleFeltNocturneNote(ctx, destination, whiteNoise, data.motif[2], barStart + beatSec * 2.75, beatSec * 2.0, 0.125, 0.28);
      if (bar % 2 === 1) {
        scheduleFeltNocturneNote(ctx, destination, whiteNoise, data.motif[3], barStart + beatSec * 3.4, beatSec * 1.8, 0.095, 0.38);
      }
      continue;
    }

    if (genre === 'ney_ambient') {
      const data = NEY_HICAZ_BARS[idx];
      // Continuous open-fifth tanbur/dem drone (D + A)
      scheduleBowedStringVoice(ctx, destination, data.drone, barStart, barSec, 0.14, 0.15, false);
      scheduleBowedStringVoice(ctx, destination, data.fifth, barStart, barSec, 0.085, 0.35, false);
      // Gentle tanbur pluck accent at bar start
      scheduleHarpPluck(ctx, destination, data.drone * 2, barStart, beatSec * 2.2, 0.11, 0.35);

      // Expressive Hicaz Ney phrase with micro-glissando transitions across 7/8 bar
      const p = data.phrase;
      const neyOffsets = [0, 0.85, 1.65, 2.3, 2.95];
      const neyDurs = [0.95, 0.9, 0.78, 0.72, 0.78];
      for (let k = 0; k < p.length; k++) {
        const fromFreq = k === 0 ? p[0] * 0.965 : p[k - 1];
        scheduleNeyPhraseNote(
          ctx,
          destination,
          whiteNoise,
          fromFreq,
          p[k],
          barStart + neyOffsets[k] * beatSec,
          neyDurs[k] * beatSec,
        );
      }

      // Authentic 7/8 Anatolian aksak (2+2+3) bendir frame drum
      if (includeDrums) {
        // 7 eighth-notes: DUM (0), tek (2), DUM (4), tek (6)
        scheduleBendirStroke(ctx, destination, whiteNoise, barStart, 'dum');
        scheduleBendirStroke(ctx, destination, whiteNoise, barStart + eighthSec * 2, 'tek');
        scheduleBendirStroke(ctx, destination, whiteNoise, barStart + eighthSec * 4, 'dum');
        scheduleBendirStroke(ctx, destination, whiteNoise, barStart + eighthSec * 5.5, 'tek');
      }
      continue;
    }

    if (genre === 'noir_rhodes') {
      const data = NOIR_RHODES_BARS[idx];
      const swingDelay = beatSec * profile.swing;

      // Iconic FM bell-tine Fender Rhodes chords with stereo autopan tremolo
      scheduleFmRhodesChord(ctx, destination, data.chord, barStart, beatSec * 2.6);
      scheduleFmRhodesChord(ctx, destination, data.chord.slice(1), barStart + beatSec * 2.5 + (swingDelay - beatSec * 0.5), beatSec * 1.4);

      // Gliding dark 808/sub bass
      scheduleSubGlideBass(ctx, destination, data.bass, data.slideTo, barStart, barSec * 0.95, 0.26);

      // Midnight bell-tine counter notes
      scheduleFmGlassBell(ctx, destination, data.bellTop[0], barStart + beatSec * 1.5, beatSec * 1.2, -0.35);
      if (bar % 2 === 1) {
        scheduleFmGlassBell(ctx, destination, data.bellTop[1], barStart + beatSec * 3.0, beatSec * 1.1, 0.35);
      }

      if (includeDrums) {
        // Swung brushed jazz ride ("ting — ting-ta — ting — ting-ta") + smoky rim
        scheduleBrushedJazzRide(ctx, destination, whiteNoise, barStart, true);
        scheduleBrushedJazzRide(ctx, destination, whiteNoise, barStart + beatSec, false);
        scheduleBrushedJazzRide(ctx, destination, whiteNoise, barStart + beatSec + swingDelay, true);
        scheduleBrushedJazzRide(ctx, destination, whiteNoise, barStart + beatSec * 2, true);
        scheduleBrushedJazzRide(ctx, destination, whiteNoise, barStart + beatSec * 3, false);
        scheduleBrushedJazzRide(ctx, destination, whiteNoise, barStart + beatSec * 3 + swingDelay, true);

        schedule80sKick(ctx, destination, barStart, 0.34);
        scheduleDustyRim(ctx, destination, whiteNoise, barStart + beatSec, 0.13, -0.22);
        scheduleDustyRim(ctx, destination, whiteNoise, barStart + beatSec * 3, 0.13, -0.22);
      }
      continue;
    }

    if (genre === 'fireplace_strings') {
      const data = WALTZ_HEARTH_BARS[idx];
      // 3/4 Waltz acoustic harp arpeggio (6 eighth-notes per 3/4 bar: 1-&-2-&-3-&)
      scheduleHarpPluck(ctx, destination, data.bass, barStart, barSec * 0.95, 0.15, -0.35);
      for (let step = 0; step < 6; step++) {
        const t = barStart + step * eighthSec;
        const isDownbeat = step === 0;
        const pan = -0.4 + (step / 5) * 0.8;
        scheduleHarpPluck(
          ctx,
          destination,
          data.harp[step],
          t,
          beatSec * 1.4,
          isDownbeat ? 0.12 : 0.085,
          pan,
        );
      }

      // Warm chamber viola/cello harmony pad holding the 3/4 measure
      data.viola.forEach((n, vi) => {
        scheduleBowedStringVoice(
          ctx,
          destination,
          n,
          barStart + 0.05,
          barSec * 0.95,
          0.068,
          vi === 0 ? -0.45 : vi === 1 ? 0.45 : 0,
          false,
        );
      });
    }
  }

  return totalSec;
}

export class LiveDarkwavePlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private loopSource: AudioBufferSourceNode | null = null;
  private chunkTimer: ReturnType<typeof setTimeout> | null = null;
  private liveChunks: Array<{gain: GainNode; endTime: number}> = [];
  private externalBufferCache = new Map<string, AudioBuffer>();
  private externalPeakOffsetCache = new Map<string, number>();
  private volume = 0.25;
  private startToken = 0;

  public start(
    volume: number,
    options: DarkwaveSynthOptions = {},
    sharedContext?: AudioContext,
  ) {
    this.stop();
    this.volume = volume;
    const token = ++this.startToken;

    const ctx = sharedContext ?? this.ctx ?? new AudioContext();
    this.ctx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const masterGain = ctx.createGain();
    const fadeInSec = Math.max(0.08, options.fadeInSec ?? 0.55);
    const startNow = ctx.currentTime;
    masterGain.gain.setValueAtTime(0.0008, startNow);
    masterGain.gain.linearRampToValueAtTime(
      Math.max(0.0001, this.volume),
      startNow + fadeInSec,
    );
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    const launchLoop = (buffer: AudioBuffer, offsetSec = 0) => {
      if (token !== this.startToken || !this.ctx || !this.masterGain) return;
      const safeOffset =
        offsetSec > 0 && offsetSec < buffer.duration - 8 ? offsetSec : 0;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      if (safeOffset > 0) {
        source.loopStart = safeOffset;
        source.loopEnd = Math.max(safeOffset + 12, buffer.duration - 1.2);
      }

      // Crisp 150ms smooth micro fade-in when jumping directly into the track's climax/drop
      if (safeOffset > 0) {
        const entryFade = this.ctx.createGain();
        const now = this.ctx.currentTime + 0.02;
        entryFade.gain.setValueAtTime(0.001, now);
        entryFade.gain.linearRampToValueAtTime(1.0, now + 0.16);
        source.connect(entryFade);
        entryFade.connect(this.masterGain);
        source.start(now, safeOffset);
      } else {
        source.connect(this.masterGain);
        source.start(this.ctx.currentTime + 0.02);
      }
      this.loopSource = source;
    };

    // Real online or user-uploaded audio file mode (starts at detected peak/climax point by default!)
    const extUrl = options.externalAudioUrl?.trim();
    const preTrimmed = isPreTrimmedMusicUrl(extUrl);
    const shouldStartAtPeak = options.startAtPeak !== false && !preTrimmed;
    if (extUrl) {
      const cachedExt = this.externalBufferCache.get(extUrl);
      if (cachedExt) {
        const peakOffset = this.externalPeakOffsetCache.get(extUrl) ?? 0;
        const effectiveOffset = shouldStartAtPeak ? peakOffset : 0;
        options.onPeakOffsetDetected?.(effectiveOffset);
        launchLoop(cachedExt, effectiveOffset);
        return;
      }
      let serverPeakSec = 0;
      void fetch(extUrl)
        .then((res) => {
          if (!res.ok) throw new Error('Audio stream unavailable');
          serverPeakSec = Number(res.headers.get('X-Peak-Offset-Sec')) || 0;
          return res.arrayBuffer();
        })
        .then((arr) => ctx.decodeAudioData(arr))
        .then((decoded) => {
          if (preTrimmed) {
            // Already cut on the server: play from 0, show where in the song it starts
            this.externalBufferCache.set(extUrl, decoded);
            this.externalPeakOffsetCache.set(extUrl, 0);
            options.onPeakOffsetDetected?.(serverPeakSec);
            launchLoop(decoded, 0);
            return;
          }
          const detectedPeak = detectAudioPeakStartOffset(decoded);
          this.externalBufferCache.set(extUrl, decoded);
          this.externalPeakOffsetCache.set(extUrl, detectedPeak);
          const effectiveOffset = shouldStartAtPeak ? detectedPeak : 0;
          options.onPeakOffsetDetected?.(effectiveOffset);
          launchLoop(decoded, effectiveOffset);
        })
        .catch(() => {
          // Graceful fallback to procedural synth if external track fails to decode
          if (token !== this.startToken) return;
          this.startLiveSynth(ctx, token, {
            ...options,
            externalAudioUrl: undefined,
          });
        });
      return;
    }

    this.startLiveSynth(ctx, token, options);
  }

  /** Pre-rendered seamless loops, shared by every player (key: genre/bpm/filter/drums/rate) */
  private static synthLoopCache = new Map<string, Promise<AudioBuffer>>();

  private static getSynthLoop(
    sampleRate: number,
    options: DarkwaveSynthOptions,
  ): Promise<AudioBuffer> {
    const genre = options.genre ?? 'darkwave';
    const profile = MUSIC_GENRE_PROFILES[genre] ?? MUSIC_GENRE_PROFILES.darkwave;
    const key = JSON.stringify({
      genre,
      bpm: options.bpm ?? profile.defaultBpm,
      cutoff: options.filterCutoff ?? 980,
      drums: options.includeDrums ?? profile.hasDrumsByDefault,
      sr: sampleRate,
    });
    let pending = LiveDarkwavePlayer.synthLoopCache.get(key);
    if (!pending) {
      pending = renderSeamlessSynthLoop(sampleRate, {
        ...options,
        externalAudioUrl: undefined,
      });
      LiveDarkwavePlayer.synthLoopCache.set(key, pending);
      pending.catch(() => LiveDarkwavePlayer.synthLoopCache.delete(key));
    }
    return pending;
  }

  /**
   * Renders the loop ahead of time (e.g. as soon as a genre is chosen), so pressing
   * play starts the music at once.
   */
  public static prewarm(sampleRate: number, options: DarkwaveSynthOptions): void {
    if (typeof OfflineAudioContext === 'undefined' || options.externalAudioUrl) return;
    void LiveDarkwavePlayer.getSynthLoop(sampleRate, options).catch(() => undefined);
  }

  /**
   * Plays a procedural genre from a loop rendered ONCE in the background (OfflineAudioContext).
   * Scheduling thousands of synth notes on the live AudioContext overloaded slower computers:
   * music and narration stuttered and cut off. A ready buffer plays as smoothly as a file.
   * Falls back to live scheduling only if offline rendering is not available.
   */
  private startLiveSynth(
    ctx: AudioContext,
    token: number,
    options: DarkwaveSynthOptions,
  ) {
    if (typeof OfflineAudioContext === 'undefined') {
      this.startScheduledSynth(ctx, token, options);
      return;
    }
    LiveDarkwavePlayer.getSynthLoop(ctx.sampleRate, options)
      .then((buffer) => {
        if (token !== this.startToken || !this.ctx || !this.masterGain) return;
        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        // short fade so a first-time render that finishes late never starts with a click
        const entry = this.ctx.createGain();
        const t = this.ctx.currentTime + 0.02;
        entry.gain.setValueAtTime(0.001, t);
        entry.gain.linearRampToValueAtTime(1, t + 0.3);
        source.connect(entry);
        entry.connect(this.masterGain);
        source.start(t);
        this.loopSource = source;
      })
      .catch(() => {
        if (token !== this.startToken) return;
        this.startScheduledSynth(ctx, token, options);
      });
  }

  /**
   * Plays a procedural genre immediately: bars are scheduled straight onto the
   * live AudioContext in short chunks (one groove cycle each) a few seconds ahead
   * of the playhead, so playback starts at once instead of waiting for an
   * offline render of the whole loop. Every chunk is the full groove (hook),
   * with no intro build-up.
   */
  private startScheduledSynth(
    ctx: AudioContext,
    token: number,
    options: DarkwaveSynthOptions,
  ) {
    const genre = options.genre ?? 'darkwave';
    const profile = MUSIC_GENRE_PROFILES[genre] ?? MUSIC_GENRE_PROFILES.darkwave;
    const barSec = getBarDurationSec(genre, options.bpm ?? profile.defaultBpm);
    const chunkBars = genre === 'darkwave' ? 8 : 4;
    const chunkSec = barSec * chunkBars;
    // Keep at least ~20s scheduled ahead so throttled background timers never leave a gap
    const lookaheadSec = Math.max(20, chunkSec * 2);
    // Small head start so the first bars are never scheduled in the past
    let nextStart = ctx.currentTime + 0.08;

    const scheduleChunk = () => {
      if (token !== this.startToken || !this.masterGain) return false;
      const chunkGain = ctx.createGain();
      chunkGain.connect(this.masterGain);
      scheduleDarkwaveBars(ctx, chunkGain, nextStart, chunkBars, {
        ...options,
        externalAudioUrl: undefined,
      });
      nextStart += chunkSec;
      this.liveChunks.push({gain: chunkGain, endTime: nextStart});
      return true;
    };

    const tick = () => {
      this.chunkTimer = null;
      if (token !== this.startToken) return;
      // Release finished chunks (after their reverb tails) to free audio nodes
      const now = ctx.currentTime;
      this.liveChunks = this.liveChunks.filter((chunk) => {
        if (chunk.endTime + 10 < now) {
          try {
            chunk.gain.disconnect();
          } catch {
            // ignore disconnect errors
          }
          return false;
        }
        return true;
      });
      // First chunk right away; later chunks spread one per tick to keep the UI smooth
      if (nextStart - ctx.currentTime < lookaheadSec && !scheduleChunk()) return;
      this.chunkTimer = setTimeout(tick, nextStart - ctx.currentTime < lookaheadSec ? 250 : 1000);
    };

    tick();
  }

  public setVolume(volume: number) {
    this.volume = volume;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(Math.max(0.0001, volume), now, 0.05);
    }
  }

  public setVolumeImmediate(volume: number, rampSec = 0.08) {
    this.volume = volume;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      const currentVal = this.masterGain.gain.value;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, currentVal), now);
      this.masterGain.gain.linearRampToValueAtTime(
        Math.max(0.0001, volume),
        now + Math.max(0.015, rampSec),
      );
    }
  }

  public rampVolume(targetVolume: number, rampDurationSec = 1.2) {
    this.volume = targetVolume;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      const currentVal = this.masterGain.gain.value;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, currentVal), now);
      this.masterGain.gain.linearRampToValueAtTime(
        Math.max(0.0001, targetVolume),
        now + Math.max(0.05, rampDurationSec),
      );
    }
  }

  public stop() {
    this.startToken += 1;
    if (this.chunkTimer !== null) {
      clearTimeout(this.chunkTimer);
      this.chunkTimer = null;
    }
    for (const chunk of this.liveChunks) {
      try {
        chunk.gain.disconnect();
      } catch {
        // ignore disconnect errors
      }
    }
    this.liveChunks = [];
    if (this.loopSource) {
      try {
        this.loopSource.stop();
        this.loopSource.disconnect();
      } catch {
        // ignore stop errors
      }
      this.loopSource = null;
    }
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.masterGain = null;
    }
  }
}

function encodeWavFromAudioBuffer(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], {type: 'audio/wav'});
}

/**
 * Renders one groove cycle of a procedural genre offline and folds the reverb/release
 * tail back onto the start, so the buffer loops without a click or a gap.
 */
export async function renderSeamlessSynthLoop(
  sampleRate: number,
  options: DarkwaveSynthOptions = {},
): Promise<AudioBuffer> {
  const genre: MusicGenre = options.genre ?? 'darkwave';
  const bpm = options.bpm ?? getDefaultBpmForGenre(genre);
  const barSec = getBarDurationSec(genre, bpm);
  const loopBars = genre === 'darkwave' ? 8 : 4;
  const loopSec = barSec * loopBars;
  const tailSec = 4;
  const loopLen = Math.round(loopSec * sampleRate);
  const tailLen = Math.round(tailSec * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, loopLen + tailLen, sampleRate);
  const master = offlineCtx.createGain();
  master.gain.setValueAtTime(1, 0);
  master.connect(offlineCtx.destination);
  scheduleDarkwaveBars(offlineCtx, master, 0, loopBars, options);
  const rendered = await offlineCtx.startRendering();

  const loop = new AudioBuffer({numberOfChannels: 2, length: loopLen, sampleRate});
  for (let ch = 0; ch < 2; ch++) {
    const src = rendered.getChannelData(Math.min(ch, rendered.numberOfChannels - 1));
    const dst = loop.getChannelData(ch);
    dst.set(src.subarray(0, loopLen));
    // what rings past the loop end is heard again at the loop start
    for (let i = 0; i < tailLen && i < loopLen; i++) dst[i] += src[loopLen + i];
  }
  return loop;
}

export async function renderDarkwaveTrackWav(
  durationSec = 38,
  options: DarkwaveSynthOptions = {},
): Promise<Blob> {
  const sampleRate = 44100;
  const genre: MusicGenre = options.genre ?? 'darkwave';
  const bpm = options.bpm ?? getDefaultBpmForGenre(genre);
  const barSec = getBarDurationSec(genre, bpm);
  const barCount = Math.ceil(durationSec / barSec);
  const totalSamples = Math.ceil(durationSec * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);
  const master = offlineCtx.createGain();
  master.gain.setValueAtTime(0.85, 0);
  master.gain.setValueAtTime(0.85, Math.max(0, durationSec - 2));
  master.gain.linearRampToValueAtTime(0.001, durationSec);
  master.connect(offlineCtx.destination);

  scheduleDarkwaveBars(offlineCtx, master, 0, barCount, options);
  const rendered = await offlineCtx.startRendering();
  return encodeWavFromAudioBuffer(rendered);
}
