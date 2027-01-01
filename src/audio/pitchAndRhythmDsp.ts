import type {
  CanonicalDrumRole,
  DetectedDrumHit,
  MusicalNoteEvent,
  ScaleType,
} from '../types/studio';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const SCALE_INTERVALS: Record<ScaleType, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  pentatonicMinor: [0, 3, 5, 7, 10],
  pentatonicMajor: [0, 2, 4, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
};

export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}

export function snapMidiToScale(
  midi: number,
  rootPitchClass: number,
  scale: ScaleType
): number {
  const rounded = Math.round(midi);
  if (scale === 'chromatic') return rounded;

  const allowed = SCALE_INTERVALS[scale];
  const pitchClass = ((rounded - rootPitchClass) % 12 + 12) % 12;
  if (allowed.includes(pitchClass)) return rounded;

  let bestDelta = 12;
  for (const interval of allowed) {
    for (const shift of [-12, 0, 12]) {
      const candidate = interval + shift;
      const delta = candidate - pitchClass;
      if (Math.abs(delta) < Math.abs(bestDelta)) {
        bestDelta = delta;
      }
    }
  }
  return rounded + bestDelta;
}

/**
 * YIN fundamental frequency detector (de Cheveigné & Kawahara, 2002)
 * with parabolic interpolation for accurate voice/humming/whistling pitch tracking.
 */
export function detectPitchYin(
  frame: Float32Array,
  sampleRate: number,
  minFreq = 75,
  maxFreq = 1250,
  threshold = 0.16
): { freq: number | null; confidence: number } {
  const halfLen = Math.floor(frame.length / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(halfLen - 1, Math.floor(sampleRate / minFreq));
  if (maxTau <= minTau) return { freq: null, confidence: 0 };

  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < halfLen; i++) {
      const delta = frame[i] - frame[i + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  // Cumulative mean normalized difference function (CMNDF)
  const cmndf = new Float32Array(maxTau + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  // Find first dip below threshold
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      tauEstimate = tau;
      break;
    }
  }

  if (tauEstimate === -1) {
    // Fallback: global minimum if reasonably periodic
    let bestVal = 1;
    let bestTau = -1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < bestVal) {
        bestVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (bestVal > 0.28 || bestTau === -1) {
      return { freq: null, confidence: 0 };
    }
    tauEstimate = bestTau;
  }

  // Parabolic interpolation around tauEstimate
  let betterTau = tauEstimate;
  if (tauEstimate > minTau && tauEstimate < maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      betterTau = tauEstimate + (s2 - s0) / denom;
    }
  }

  const freq = sampleRate / betterTau;
  const confidence = Math.max(0, Math.min(1, 1 - cmndf[tauEstimate]));
  if (!Number.isFinite(freq) || freq < minFreq || freq > maxFreq) {
    return { freq: null, confidence: 0 };
  }
  return { freq, confidence };
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export interface MelodyTranscribeOptions {
  rootPitchClass?: number;
  scale?: ScaleType;
  quantizeBpm?: number | null;
  minNoteDurationSec?: number;
}

/**
 * Transcribes a mono PCM vocal/hummed/whistled recording into clean, quantized MIDI notes
 * ready to be played by any real sampled instrument.
 */
export function transcribeMelodyFromPcm(
  samples: Float32Array,
  sampleRate: number,
  options?: MelodyTranscribeOptions
): MusicalNoteEvent[] {
  const rootPitchClass = options?.rootPitchClass ?? 0;
  const scale = options?.scale ?? 'chromatic';
  const minNoteDurationSec = options?.minNoteDurationSec ?? 0.08;

  const frameSize = 2048;
  const hopSize = 512;
  if (samples.length < frameSize) return [];

  // Global peak RMS for adaptive noise floor
  let maxRms = 0;
  const frameRms: number[] = [];
  const rawMidis: Array<number | null> = [];

  for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
    const frame = samples.subarray(start, start + frameSize);
    let sq = 0;
    for (let i = 0; i < frame.length; i++) sq += frame[i] * frame[i];
    const rms = Math.sqrt(sq / frame.length);
    frameRms.push(rms);
    if (rms > maxRms) maxRms = rms;
  }

  if (maxRms < 0.008) return [];
  const silenceFloor = Math.max(0.01, maxRms * 0.14);

  for (let idx = 0; idx < frameRms.length; idx++) {
    if (frameRms[idx] < silenceFloor) {
      rawMidis.push(null);
      continue;
    }
    const start = idx * hopSize;
    const frame = samples.subarray(start, start + frameSize);
    const { freq, confidence } = detectPitchYin(frame, sampleRate);
    if (freq && confidence > 0.62) {
      const midi = snapMidiToScale(freqToMidi(freq), rootPitchClass, scale);
      rawMidis.push(Math.max(36, Math.min(96, midi)));
    } else {
      rawMidis.push(null);
    }
  }

  // 5-frame median filter to remove pitch blips
  const smoothed: Array<number | null> = rawMidis.map((val, i) => {
    if (val === null) return null;
    const windowVals: number[] = [];
    for (let j = Math.max(0, i - 2); j <= Math.min(rawMidis.length - 1, i + 2); j++) {
      const v = rawMidis[j];
      if (v !== null) windowVals.push(v);
    }
    if (windowVals.length < 2) return null;
    return Math.round(medianOf(windowVals));
  });

  // Segment contiguous pitch runs into discrete MusicalNoteEvents
  const notes: MusicalNoteEvent[] = [];
  const hopSec = hopSize / sampleRate;
  let runMidi: number | null = null;
  let runStartIdx = 0;
  let runRmsSum = 0;
  let runFrames = 0;

  const flushRun = (endIdx: number) => {
    if (runMidi === null) return;
    const startSec = runStartIdx * hopSec;
    const durationSec = (endIdx - runStartIdx) * hopSec;
    if (durationSec >= minNoteDurationSec) {
      const avgRms = runFrames > 0 ? runRmsSum / runFrames : maxRms * 0.5;
      const normLoudness = Math.min(1, avgRms / Math.max(0.02, maxRms));
      const velocity = Math.round(58 + normLoudness * 60);
      notes.push({
        id: `n-${notes.length + 1}-${Math.round(startSec * 1000)}`,
        midi: runMidi,
        noteName: midiToNoteName(runMidi),
        startSec,
        durationSec,
        velocity,
      });
    }
    runMidi = null;
    runRmsSum = 0;
    runFrames = 0;
  };

  for (let i = 0; i < smoothed.length; i++) {
    const midi = smoothed[i];
    if (midi === null) {
      flushRun(i);
      continue;
    }
    if (runMidi === null) {
      runMidi = midi;
      runStartIdx = i;
      runRmsSum = frameRms[i];
      runFrames = 1;
    } else if (midi === runMidi) {
      runRmsSum += frameRms[i];
      runFrames++;
    } else {
      flushRun(i);
      runMidi = midi;
      runStartIdx = i;
      runRmsSum = frameRms[i];
      runFrames = 1;
    }
  }
  flushRun(smoothed.length);

  if (!notes.length) return [];

  // Trim leading silence so the melody begins promptly
  const firstStart = notes[0].startSec;
  let normalized = notes.map((n) => ({
    ...n,
    startSec: Math.max(0, Number((n.startSec - firstStart).toFixed(3))),
    durationSec: Number(n.durationSec.toFixed(3)),
  }));

  // Optional tempo grid quantization (16th-note grid)
  if (options?.quantizeBpm && options.quantizeBpm > 40) {
    const stepSec = 60 / options.quantizeBpm / 4;
    normalized = normalized.map((n) => ({
      ...n,
      startSec: Number((Math.round(n.startSec / stepSec) * stepSec).toFixed(3)),
      durationSec: Number(Math.max(stepSec, Math.round(n.durationSec / stepSec) * stepSec).toFixed(3)),
    }));
  }

  return normalized;
}

/**
 * Re-maps an existing transcribed melody to a new musical scale without needing to re-record.
 */
export function requantizeMelodyScale(
  notes: MusicalNoteEvent[],
  rootPitchClass: number,
  scale: ScaleType
): MusicalNoteEvent[] {
  return notes.map((n) => {
    const snapped = snapMidiToScale(n.midi, rootPitchClass, scale);
    return {
      ...n,
      midi: snapped,
      noteName: midiToNoteName(snapped),
    };
  });
}

/**
 * Detects percussive rhythm onsets (desk tapping, clapping, beatboxing) and classifies each hit
 * into Kick (low-frequency), Snare/Clap (mid-frequency), or Hi-Hat (high-frequency) based on
 * spectral band energy + zero-crossing rate, then quantizes onto a 16-step drum pattern.
 */
export function transcribeRhythmFromPcm(
  samples: Float32Array,
  sampleRate: number,
  bpm: number
): { hits: DetectedDrumHit[]; steps: boolean[][] } {
  const steps = Array.from({ length: 8 }, () => Array.from({ length: 16 }, () => false));
  const frameSize = 512;
  const hopSize = 256;
  if (samples.length < frameSize * 2) return { hits: [], steps };

  // Compute short-time RMS energy envelope
  const energies: number[] = [];
  let maxEnergy = 0;
  for (let start = 0; start + frameSize <= samples.length; start += hopSize) {
    let sum = 0;
    for (let i = 0; i < frameSize; i++) {
      const s = samples[start + i];
      sum += s * s;
    }
    const rms = Math.sqrt(sum / frameSize);
    energies.push(rms);
    if (rms > maxEnergy) maxEnergy = rms;
  }

  if (maxEnergy < 0.012) return { hits: [], steps };

  // Positive first-order energy difference (onset flux)
  const flux = energies.map((e, i) => (i === 0 ? 0 : Math.max(0, e - energies[i - 1])));
  const hopSec = hopSize / sampleRate;
  const minInterOnsetFrames = Math.max(2, Math.round(0.085 / hopSec));

  const detectedFrames: number[] = [];
  const floor = maxEnergy * 0.16;

  for (let i = 2; i < flux.length - 1; i++) {
    // Local moving average over 12 frames
    let localSum = 0;
    let count = 0;
    for (let j = Math.max(0, i - 6); j <= Math.min(flux.length - 1, i + 6); j++) {
      localSum += flux[j];
      count++;
    }
    const localMean = localSum / Math.max(1, count);
    const isPeak = flux[i] > flux[i - 1] && flux[i] >= flux[i + 1];
    const aboveThresh = flux[i] > Math.max(floor * 0.45, localMean * 2.15) && energies[i] > floor;

    if (isPeak && aboveThresh) {
      const lastFrame = detectedFrames[detectedFrames.length - 1];
      if (lastFrame === undefined || i - lastFrame >= minInterOnsetFrames) {
        detectedFrames.push(i);
      }
    }
  }

  if (!detectedFrames.length) return { hits: [], steps };

  const firstHitSec = detectedFrames[0] * hopSec;
  const stepSec = 60 / Math.max(50, bpm) / 4;
  const hits: DetectedDrumHit[] = [];

  for (let idx = 0; idx < detectedFrames.length; idx++) {
    const fIdx = detectedFrames[idx];
    const sampleStart = fIdx * hopSize;
    const windowEnd = Math.min(samples.length, sampleStart + Math.floor(sampleRate * 0.045));
    const slice = samples.subarray(sampleStart, windowEnd);

    const role = classifyPercussiveTransient(slice, sampleRate);
    const relTimeSec = Math.max(0, fIdx * hopSec - firstHitSec);
    const quantizedStep = Math.round(relTimeSec / stepSec) % 16;
    const velocity = Math.max(0.45, Math.min(1, energies[fIdx] / maxEnergy));

    hits.push({
      id: `hit-${idx + 1}`,
      role,
      timeSec: Number(relTimeSec.toFixed(3)),
      step: quantizedStep,
      velocity,
    });

    const row = role === 'kick' ? 0 : role === 'snare' ? 1 : role === 'clap' ? 2 : 3;
    steps[row][quantizedStep] = true;
  }

  return { hits, steps };
}

/**
 * Classifies a short percussive burst into kick / snare / hihatClosed using
 * first-order low-pass energy ratio and zero-crossing rate (ZCR).
 */
function classifyPercussiveTransient(slice: Float32Array, sampleRate: number): CanonicalDrumRole {
  if (slice.length < 32) return 'snare';

  // Single-pole lowpass around 240Hz to measure low-end punch
  const rcLow = 1 / (2 * Math.PI * 240);
  const dt = 1 / sampleRate;
  const alphaLow = dt / (rcLow + dt);

  let lp = 0;
  let lowEnergy = 0;
  let totalEnergy = 0;
  let zeroCrossings = 0;

  for (let i = 0; i < slice.length; i++) {
    const x = slice[i];
    lp = lp + alphaLow * (x - lp);
    lowEnergy += lp * lp;
    totalEnergy += x * x;
    if (i > 0 && ((slice[i - 1] >= 0 && x < 0) || (slice[i - 1] < 0 && x >= 0))) {
      zeroCrossings++;
    }
  }

  const lowRatio = totalEnergy > 1e-8 ? lowEnergy / totalEnergy : 0;
  const zcrHz = (zeroCrossings / (slice.length / sampleRate)) * 0.5;

  if (lowRatio > 0.36 && zcrHz < 520) return 'kick';
  if (zcrHz > 1850 || lowRatio < 0.06) return 'hihatClosed';
  return 'snare';
}
