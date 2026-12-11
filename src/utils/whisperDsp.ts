/**
 * Pure PCM Acoustic Whisper Synthesizer & Seamless Lead+Whisper Splicer.
 *
 * Transforms modal neural TTS speech into a genuinely natural, warm, close-mic
 * human whisper using an 8-band Bark-spaced formant channel vocoder blended
 * gently with high-passed vocal articulation:
 *
 * - Removes periodic low chest fundamental buzz (< 300 Hz) that betrays normal speech
 * - Captures each spoken vowel & consonant formant envelope across 8 bands (500 Hz – 5.2 kHz)
 * - Excites those exact mouth formants with soft, syllable-locked breath noise
 *   (strictly gated to 0 during silence so there is ZERO static hiss!)
 * - Preserves subtle natural voice presence (26% high-passed voice + 74% breathy formant whisper)
 *   so the closing phrase ("yok olmaktır o.") remains warm, emotional, and crystal-clear
 * - Splices the normal spoken lead into the whispered ending with a short organic breath seam
 *   and smooth cosine fade (never harsh cuts or dead digital gaps).
 */

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

class BiquadFilter {
  private z1 = 0;
  private z2 = 0;
  private readonly c: BiquadCoeffs;

  constructor(coeffs: BiquadCoeffs) {
    this.c = coeffs;
  }

  processSample(x: number): number {
    const y = this.c.b0 * x + this.z1;
    this.z1 = this.c.b1 * x - this.c.a1 * y + this.z2;
    this.z2 = this.c.b2 * x - this.c.a2 * y;
    return y;
  }
}

function makeBandpassCoeffs(
  sampleRate: number,
  centerHz: number,
  q: number,
): BiquadCoeffs {
  const omega = (2 * Math.PI * centerHz) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const alpha = sinW / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: alpha / a0,
    b1: 0,
    b2: -alpha / a0,
    a1: (-2 * cosW) / a0,
    a2: (1 - alpha) / a0,
  };
}

function makeHighpassCoeffs(
  sampleRate: number,
  cutoffHz: number,
  q = 0.7071,
): BiquadCoeffs {
  const omega = (2 * Math.PI * cutoffHz) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const alpha = sinW / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: (1 + cosW) / (2 * a0),
    b1: -(1 + cosW) / a0,
    b2: (1 + cosW) / (2 * a0),
    a1: (-2 * cosW) / a0,
    a2: (1 - alpha) / a0,
  };
}

function makeLowpassCoeffs(
  sampleRate: number,
  cutoffHz: number,
  q = 0.7071,
): BiquadCoeffs {
  const omega = (2 * Math.PI * cutoffHz) / sampleRate;
  const sinW = Math.sin(omega);
  const cosW = Math.cos(omega);
  const alpha = sinW / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: (1 - cosW) / (2 * a0),
    b1: (1 - cosW) / a0,
    b2: (1 - cosW) / (2 * a0),
    a1: (-2 * cosW) / a0,
    a2: (1 - alpha) / a0,
  };
}

/** Deterministic PRNG (Mulberry32) so synthesized whisper output is reproducible & cache-stable */
function createSeededNoise(seed = 0x5a4d5331): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return u * 2 - 1;
  };
}

export function computeActiveRms(samples: Float32Array, gateThreshold = 0.006): number {
  let sumSq = 0;
  let count = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i];
    if (Math.abs(v) >= gateThreshold) {
      sumSq += v * v;
      count++;
    }
  }
  if (count === 0) {
    let allSq = 0;
    for (let i = 0; i < samples.length; i++) allSq += samples[i] * samples[i];
    return Math.sqrt(allSq / Math.max(1, samples.length));
  }
  return Math.sqrt(sumSq / count);
}

/**
 * Computes average zero-crossing rate over active speech regions (higher ZCR = breathier unvoiced whisper).
 */
export function computeActiveZeroCrossingRate(
  samples: Float32Array,
  sampleRate = 24000,
): number {
  let crossings = 0;
  let activeSamples = 0;
  const gate = 0.008;
  for (let i = 1; i < samples.length; i++) {
    if (Math.abs(samples[i]) > gate || Math.abs(samples[i - 1]) > gate) {
      activeSamples++;
      if ((samples[i] >= 0 && samples[i - 1] < 0) || (samples[i] < 0 && samples[i - 1] >= 0)) {
        crossings++;
      }
    }
  }
  if (activeSamples < 16) return 0;
  return (crossings / activeSamples) * sampleRate;
}

/**
 * Trims leading and/or trailing silence from float32 PCM while keeping a tiny natural margin.
 */
export function trimSilencePcm(
  samples: Float32Array,
  sampleRate: number,
  options: {trimStart?: boolean; trimEnd?: boolean; threshold?: number; marginSec?: number} = {},
): Float32Array {
  const {
    trimStart = true,
    trimEnd = true,
    threshold = 0.007,
    marginSec = 0.025,
  } = options;
  if (samples.length === 0) return samples;

  const margin = Math.round(sampleRate * marginSec);
  let start = 0;
  let end = samples.length;

  if (trimStart) {
    while (start < samples.length && Math.abs(samples[start]) < threshold) {
      start++;
    }
    start = Math.max(0, start - margin);
  }

  if (trimEnd) {
    while (end > start && Math.abs(samples[end - 1]) < threshold) {
      end--;
    }
    end = Math.min(samples.length, end + margin);
  }

  if (end <= start) return samples;
  return samples.slice(start, end);
}

/**
 * Converts a modal speech PCM buffer into a genuine, natural, warm close-mic whisper.
 */
export function synthesizeNaturalWhisperPcm(
  input: Float32Array,
  sampleRate = 24000,
  options: {
    /** Target RMS relative to input (default 0.58 — clearly hushed yet audible over 13% music) */
    targetRmsRatio?: number;
    /** Explicit target RMS (overrides targetRmsRatio when provided) */
    targetRms?: number;
    /** True RMS-calibrated breath-vocoder energy mix 0..1 (default 0.88 for authentic natural whisper) */
    breathMix?: number;
  } = {},
): Float32Array {
  if (input.length === 0) return new Float32Array(0);

  const {targetRmsRatio = 0.58, targetRms, breathMix = 0.88} = options;
  const n = input.length;
  const vocodedBuf = new Float32Array(n);
  const thinVoiceBuf = new Float32Array(n);
  const out = new Float32Array(n);

  // 10 Bark-spaced formant bands capturing Turkish vowels (a,e,ı,i,o,ö,u,ü) and airy whispered consonants
  const bandDefs = [
    {hz: 560, q: 2.5, gain: 0.75},
    {hz: 800, q: 2.7, gain: 0.95},
    {hz: 1100, q: 2.9, gain: 1.2},
    {hz: 1480, q: 3.1, gain: 1.35},
    {hz: 1960, q: 3.2, gain: 1.4},
    {hz: 2550, q: 3.2, gain: 1.35},
    {hz: 3280, q: 3.2, gain: 1.2},
    {hz: 4180, q: 3.1, gain: 1.0},
    {hz: 5250, q: 3.0, gain: 0.78},
    {hz: 6450, q: 2.8, gain: 0.52},
  ];

  const bands = bandDefs.map((b) => ({
    voiceBp: new BiquadFilter(makeBandpassCoeffs(sampleRate, b.hz, b.q)),
    noiseBp: new BiquadFilter(makeBandpassCoeffs(sampleRate, b.hz, b.q)),
    env: 0,
    gain: b.gain,
  }));

  // Steep high-pass removes all vocal-fold fundamental buzz (< 520 Hz) from the subtle voice contour layer
  const hp1 = new BiquadFilter(makeHighpassCoeffs(sampleRate, 520, 0.707));
  const hp2 = new BiquadFilter(makeHighpassCoeffs(sampleRate, 460, 0.707));
  const airLp = new BiquadFilter(makeLowpassCoeffs(sampleRate, 7200, 0.75));
  const noiseToneLp = new BiquadFilter(makeLowpassCoeffs(sampleRate, 7400, 0.7));

  const atkAlpha = Math.exp(-1 / (sampleRate * 0.005)); // 5ms crisp consonant attack
  const relAlpha = Math.exp(-1 / (sampleRate * 0.022)); // 22ms smooth syllable release
  const gateAtk = Math.exp(-1 / (sampleRate * 0.007));
  const gateRel = Math.exp(-1 / (sampleRate * 0.04));

  const rand = createSeededNoise();
  let broadbandEnv = 0;
  let gateGain = 0;
  const inputRms = Math.max(0.015, computeActiveRms(input));
  const gateFloor = inputRms * 0.085;

  for (let i = 0; i < n; i++) {
    const x = input[i];
    const absX = Math.abs(x);

    // Smooth syllable speech gate so inter-word silence stays 100% hiss-free
    broadbandEnv =
      absX > broadbandEnv
        ? atkAlpha * broadbandEnv + (1 - atkAlpha) * absX
        : relAlpha * broadbandEnv + (1 - relAlpha) * absX;
    const rawGate =
      broadbandEnv > gateFloor
        ? 1
        : Math.max(0, broadbandEnv / Math.max(1e-6, gateFloor));
    gateGain =
      rawGate > gateGain
        ? gateAtk * gateGain + (1 - gateAtk) * rawGate
        : gateRel * gateGain + (1 - gateRel) * rawGate;

    // Soft quasi-Gaussian breath turbulence
    const white = (rand() + rand() + rand()) * 0.58;
    const breathSource = noiseToneLp.processSample(white);

    let vocoded = 0;
    for (let b = 0; b < bands.length; b++) {
      const band = bands[b];
      const vBand = band.voiceBp.processSample(x);
      const absV = Math.abs(vBand);
      band.env =
        absV > band.env
          ? atkAlpha * band.env + (1 - atkAlpha) * absV
          : relAlpha * band.env + (1 - relAlpha) * absV;

      const nBand = band.noiseBp.processSample(breathSource);
      vocoded += nBand * band.env * band.gain;
    }

    vocodedBuf[i] = vocoded * gateGain;
    thinVoiceBuf[i] = hp2.processSample(hp1.processSample(x)) * gateGain;
  }

  // Calibrate BOTH layers by their true active RMS so `breathMix` is exact acoustic energy ratio
  const vocRms = Math.max(1e-5, computeActiveRms(vocodedBuf, 0.001));
  const thinRms = Math.max(1e-5, computeActiveRms(thinVoiceBuf, 0.002));
  const vocScale = breathMix / vocRms;
  const thinScale = (1 - breathMix) / thinRms;

  for (let i = 0; i < n; i++) {
    const blended = vocodedBuf[i] * vocScale + thinVoiceBuf[i] * thinScale;
    out[i] = airLp.processSample(blended);
  }

  // RMS match whisper cleanly relative to the speaker's lead voice
  const rawOutRms = computeActiveRms(out, 0.003);
  const desiredRms = targetRms ?? inputRms * targetRmsRatio;
  if (rawOutRms > 1e-5) {
    const gain = Math.min(4.5, desiredRms / rawOutRms);
    for (let i = 0; i < n; i++) {
      const v = out[i] * gain;
      out[i] = Math.tanh(v * 1.15) / 1.15;
    }
  }

  // Soft 25ms cosine fade-in and 35ms fade-out
  const fadeIn = Math.min(Math.floor(n * 0.2), Math.round(sampleRate * 0.025));
  for (let i = 0; i < fadeIn; i++) {
    const t = i / Math.max(1, fadeIn);
    out[i] *= 0.5 - 0.5 * Math.cos(Math.PI * t);
  }
  const fadeOut = Math.min(Math.floor(n * 0.25), Math.round(sampleRate * 0.035));
  for (let i = 0; i < fadeOut; i++) {
    const t = i / Math.max(1, fadeOut);
    out[n - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * t);
  }

  return out;
}

/**
 * Soft, intimate "half-whisper" that KEEPS the real voice, so the closing words
 * stay clear and clean. The old vocoder (synthesizeNaturalWhisperPcm) rebuilt the
 * words out of noise, which on real TTS sounded like static / a broken radio.
 *
 * - Thins the chest buzz a little (high-pass 150 Hz) and rolls off harsh highs (low-pass 5.2 kHz)
 * - Adds a light breath layer that follows the voice's own loudness (silences stay silent)
 * - Brings the level down to the requested target with a clean gain (no saturation),
 *   only catching rare peaks with a soft limiter
 */
export function synthesizeSoftWhisperPcm(
  input: Float32Array,
  sampleRate = 24000,
  options: {
    /** Explicit target active RMS for the result */
    targetRms?: number;
    /** Target RMS relative to the input when targetRms is not given (default 0.6) */
    targetRmsRatio?: number;
    /** Breath layer energy relative to the voice layer (default 0.2) */
    breathAmount?: number;
  } = {},
): Float32Array {
  const n = input.length;
  if (n === 0) return new Float32Array(0);
  const {targetRmsRatio = 0.6, breathAmount = 0.2} = options;

  const hp = new BiquadFilter(makeHighpassCoeffs(sampleRate, 150, 0.707));
  const lp = new BiquadFilter(makeLowpassCoeffs(sampleRate, 5200, 0.6));
  const breathBp = new BiquadFilter(makeBandpassCoeffs(sampleRate, 2600, 0.8));
  const breathLp = new BiquadFilter(makeLowpassCoeffs(sampleRate, 6000, 0.7));
  const rand = createSeededNoise(0x2f6e1d3b);

  const atk = Math.exp(-1 / (sampleRate * 0.008));
  const rel = Math.exp(-1 / (sampleRate * 0.03));
  const inputRms = Math.max(0.01, computeActiveRms(input));
  const gateFloor = inputRms * 0.15;

  const voiceBuf = new Float32Array(n);
  const breathBuf = new Float32Array(n);
  let env = 0;
  for (let i = 0; i < n; i++) {
    const x = input[i];
    const a = Math.abs(x);
    env = a > env ? atk * env + (1 - atk) * a : rel * env + (1 - rel) * a;
    voiceBuf[i] = lp.processSample(hp.processSample(x));
    const gateRatio = Math.min(1, env / Math.max(1e-6, gateFloor));
    const gate = gateRatio * gateRatio;
    const noise = breathLp.processSample(breathBp.processSample(rand()));
    breathBuf[i] = noise * env * gate;
  }

  const voiceRms = Math.max(1e-5, computeActiveRms(voiceBuf, 0.002));
  const breathRms = Math.max(1e-6, computeActiveRms(breathBuf, 0.0005));
  const breathScale = (voiceRms * breathAmount) / breathRms;

  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = voiceBuf[i] + breathBuf[i] * breathScale;

  const outRms = computeActiveRms(out, 0.002);
  const desired = options.targetRms ?? inputRms * targetRmsRatio;
  const gain = outRms > 1e-5 ? Math.min(3, desired / outRms) : 1;
  const knee = 0.9;
  for (let i = 0; i < n; i++) {
    const v = out[i] * gain;
    const av = Math.abs(v);
    out[i] = av <= knee ? v : Math.sign(v) * (knee + 0.1 * Math.tanh((av - knee) / 0.1));
  }

  const fadeIn = Math.min(Math.floor(n * 0.2), Math.round(sampleRate * 0.02));
  for (let i = 0; i < fadeIn; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, fadeIn));
  const fadeOut = Math.min(Math.floor(n * 0.25), Math.round(sampleRate * 0.04));
  for (let i = 0; i < fadeOut; i++) {
    out[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, fadeOut));
  }
  return out;
}

/**
 * Realistic whisper by LPC re-synthesis (the classic speech-science way):
 * every 10 ms the shape of the mouth/throat (the formants that make the words
 * understandable) is measured from the real voice, the vocal-fold buzz is thrown
 * away completely, and the same mouth shape is played with breath noise instead.
 * That is exactly what a real whisper is: no vocal-fold vibration, words formed
 * only by the mouth and the air.
 */
export function synthesizeLpcWhisperPcm(
  input: Float32Array,
  sampleRate = 24000,
  options: {
    /** Explicit target active RMS for the result */
    targetRms?: number;
    /** Target RMS relative to the input when targetRms is not given (default 0.55) */
    targetRmsRatio?: number;
  } = {},
): Float32Array {
  const n = input.length;
  if (n === 0) return new Float32Array(0);
  const {targetRmsRatio = 0.55} = options;

  const order = Math.max(12, Math.round(sampleRate / 1000) + 4); // 28 at 24 kHz
  const frame = Math.round(sampleRate * 0.025); // 25 ms
  const hop = Math.round(frame / 2);
  const preEmph = 0.94;

  // 1) Drop the vocal-fold pitch region first (so no hum is modelled), then
  //    pre-emphasis so the high formants are modelled as well as the low ones
  const pitchCut1 = new BiquadFilter(makeHighpassCoeffs(sampleRate, 280, 0.707));
  const pitchCut2 = new BiquadFilter(makeHighpassCoeffs(sampleRate, 280, 0.707));
  const pre = new Float32Array(n);
  let prevClean = 0;
  for (let i = 0; i < n; i++) {
    const clean = pitchCut2.processSample(pitchCut1.processSample(input[i]));
    pre[i] = clean - preEmph * prevClean;
    prevClean = clean;
  }

  const win = new Float32Array(frame);
  for (let i = 0; i < frame; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (frame - 1));
  // Hann at 50% overlap sums to ~1, so overlap-add keeps the level steady
  const outPre = new Float32Array(n + frame);
  const rand = createSeededNoise(0x7a11c0de);
  const gauss = () => {
    // Box-Muller from two uniforms in [0,1)
    const u = Math.max(1e-9, (rand() + 1) / 2);
    const v = (rand() + 1) / 2;
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const frameBuf = new Float64Array(frame);
  const r = new Float64Array(order + 1);
  const a = new Float64Array(order + 1);
  const tmp = new Float64Array(order + 1);
  const syn = new Float64Array(frame);
  // Bandwidth expansion keeps the filters stable and the whisper soft, not ringing
  const bwGamma = 0.985;

  const inputRms = Math.max(0.005, computeActiveRms(input));
  // Silence is judged on the real (not pre-emphasised) signal, so soft word endings are kept
  let winSq = 0;
  for (let i = 0; i < frame; i++) winSq += win[i] * win[i];
  const silenceRms = inputRms * 0.03;

  for (let start = 0; start < n; start += hop) {
    let energy = 0;
    let rawEnergy = 0;
    for (let i = 0; i < frame; i++) {
      const inside = start + i < n;
      const v = (inside ? pre[start + i] : 0) * win[i];
      const raw = (inside ? input[start + i] : 0) * win[i];
      frameBuf[i] = v;
      energy += v * v;
      rawEnergy += raw * raw;
    }
    if (Math.sqrt(rawEnergy / winSq) < silenceRms) continue; // silence stays silent: no hiss

    // Autocorrelation with a lag window and white-noise correction
    for (let k = 0; k <= order; k++) {
      let acc = 0;
      for (let i = k; i < frame; i++) acc += frameBuf[i] * frameBuf[i - k];
      const lagWin = Math.exp(-0.5 * ((2 * Math.PI * 60 * k) / sampleRate) ** 2);
      r[k] = acc * lagWin;
    }
    r[0] *= 1.0001;
    if (r[0] <= 0) continue;

    // Levinson-Durbin
    a.fill(0);
    a[0] = 1;
    let err = r[0];
    for (let i = 1; i <= order; i++) {
      let acc = r[i];
      for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
      const k = -acc / err;
      tmp.set(a);
      for (let j = 1; j < i; j++) a[j] = tmp[j] + k * tmp[i - j];
      a[i] = k;
      err *= 1 - k * k;
      if (err <= 0) break;
    }
    let g = 1;
    for (let j = 1; j <= order; j++) {
      g *= bwGamma;
      a[j] *= g;
    }

    // Noise excitation through the all-pole mouth filter
    let prevNoise = 0;
    for (let i = 0; i < frame; i++) {
      const raw = gauss();
      // a gentle tilt so the breath is not hissy: mostly white with a little low-pass
      const excite = raw * 0.85 + prevNoise * 0.15;
      prevNoise = raw;
      let y = excite;
      for (let j = 1; j <= order; j++) {
        const idx = i - j;
        if (idx >= 0) y -= a[j] * syn[idx];
      }
      syn[i] = y;
    }

    // Match each frame's energy to the real speech frame, then overlap-add
    let synEnergy = 0;
    for (let i = 0; i < frame; i++) {
      const v = syn[i] * win[i];
      syn[i] = v;
      synEnergy += v * v;
    }
    const scale =
      Number.isFinite(synEnergy) && synEnergy > 1e-12 ? Math.sqrt(energy / synEnergy) : 0;
    if (!Number.isFinite(scale) || scale === 0) continue;
    for (let i = 0; i < frame; i++) outPre[start + i] += syn[i] * scale;
  }

  // 2) De-emphasis back to a natural tilt, then remove rumble and harsh top
  // A whisper has almost nothing below ~300 Hz (no vocal-fold buzz), so cut the rumble firmly
  const hp = new BiquadFilter(makeHighpassCoeffs(sampleRate, 300, 0.707));
  const hp2 = new BiquadFilter(makeHighpassCoeffs(sampleRate, 260, 0.707));
  const lp = new BiquadFilter(makeLowpassCoeffs(sampleRate, 7000, 0.7));
  const out = new Float32Array(n);
  let de = 0;
  for (let i = 0; i < n; i++) {
    de = outPre[i] + preEmph * de;
    out[i] = lp.processSample(hp2.processSample(hp.processSample(de)));
  }

  // 3) Level: quieter than the spoken lead, clean gain, only rare peaks soft-limited
  const outRms = computeActiveRms(out, 0.001);
  const desired = options.targetRms ?? inputRms * targetRmsRatio;
  const gain = outRms > 1e-6 ? Math.min(6, desired / outRms) : 1;
  const knee = 0.9;
  for (let i = 0; i < n; i++) {
    const v = out[i] * gain;
    const av = Math.abs(v);
    out[i] = av <= knee ? v : Math.sign(v) * (knee + 0.1 * Math.tanh((av - knee) / 0.1));
  }

  const fadeIn = Math.min(Math.floor(n * 0.2), Math.round(sampleRate * 0.02));
  for (let i = 0; i < fadeIn; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, fadeIn));
  const fadeOut = Math.min(Math.floor(n * 0.25), Math.round(sampleRate * 0.05));
  for (let i = 0; i < fadeOut; i++) {
    out[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, fadeOut));
  }
  return out;
}

/**
 * Splices a normal spoken lead phrase and an acoustically whispered closing phrase
 * into one continuous float32 mono buffer with an organic, natural human breath transition.
 */
export function spliceLeadAndNaturalWhisperPcm(
  leadPcm: Float32Array,
  whisperSourcePcm: Float32Array,
  sampleRate = 24000,
  breathPauseSec = 0.075,
): Float32Array {
  const cleanLead = trimSilencePcm(leadPcm, sampleRate, {
    trimStart: false,
    trimEnd: true,
    threshold: 0.008,
    marginSec: 0.03,
  });
  const cleanWhisperSrc = trimSilencePcm(whisperSourcePcm, sampleRate, {
    trimStart: true,
    trimEnd: false,
    threshold: 0.008,
    marginSec: 0.02,
  });

  const leadRms = Math.max(0.02, computeActiveRms(cleanLead));
  // Real whisper (no vocal-fold buzz) at ~55% of the lead level
  const whispered = synthesizeLpcWhisperPcm(cleanWhisperSrc, sampleRate, {
    targetRms: leadRms * 0.55,
  });

  // Gentle 20ms tail taper on lead so transition sounds effortless
  const leadFade = Math.min(
    Math.floor(cleanLead.length * 0.15),
    Math.round(sampleRate * 0.022),
  );
  const leadCopy = new Float32Array(cleanLead);
  for (let i = 0; i < leadFade; i++) {
    const t = i / Math.max(1, leadFade);
    leadCopy[leadCopy.length - 1 - i] *= 0.5 - 0.5 * Math.cos(Math.PI * t);
  }

  const pauseSamples = Math.max(0, Math.round(sampleRate * breathPauseSec));
  const merged = new Float32Array(
    leadCopy.length + pauseSamples + whispered.length,
  );
  merged.set(leadCopy, 0);
  merged.set(whispered, leadCopy.length + pauseSamples);
  return merged;
}

/** Converts Int16 little-endian PCM Buffer to normalized Float32Array (-1..1). */
export function int16BufferToFloat32(buf: Buffer): Float32Array {
  const sampleCount = Math.floor(buf.length / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = buf.readInt16LE(i * 2) / 32768;
  }
  return out;
}

/** Converts normalized Float32Array (-1..1) back to Int16 little-endian PCM Buffer. */
export function float32ToInt16Buffer(samples: Float32Array): Buffer {
  const buf = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }
  return buf;
}
