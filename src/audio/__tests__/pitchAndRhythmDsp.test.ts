import { describe, expect, it } from 'vitest';
import {
  detectPitchYin,
  freqToMidi,
  midiToNoteName,
  snapMidiToScale,
  transcribeMelodyFromPcm,
  transcribeRhythmFromPcm,
} from '../pitchAndRhythmDsp';

function generateHarmonicTone(
  freq: number,
  durationSec: number,
  sampleRate: number,
  amplitude = 0.6
): Float32Array {
  const len = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    // Fundamental + subtle 2nd/3rd harmonic like human humming
    out[i] =
      amplitude *
      (0.75 * Math.sin(2 * Math.PI * freq * t) +
        0.18 * Math.sin(2 * Math.PI * freq * 2 * t) +
        0.07 * Math.sin(2 * Math.PI * freq * 3 * t));
  }
  return out;
}

describe('pitchAndRhythmDsp', () => {
  it('detects A4 (440 Hz) and C4 (261.63 Hz) accurately using YIN', () => {
    const sr = 44100;
    const frameA4 = generateHarmonicTone(440, 0.06, sr).subarray(0, 2048);
    const resA4 = detectPitchYin(frameA4, sr);
    expect(resA4.freq).not.toBeNull();
    expect(Math.abs((resA4.freq ?? 0) - 440)).toBeLessThan(2.5);
    expect(Math.round(freqToMidi(resA4.freq ?? 440))).toBe(69);

    const frameC4 = generateHarmonicTone(261.63, 0.06, sr).subarray(0, 2048);
    const resC4 = detectPitchYin(frameC4, sr);
    expect(resC4.freq).not.toBeNull();
    expect(Math.round(freqToMidi(resC4.freq ?? 261.63))).toBe(60);
    expect(midiToNoteName(60)).toBe('C4');
  });

  it('snaps off-scale MIDI notes to the selected musical scale', () => {
    // C#4 (61) snapped to C major -> C4 (60) or D4 (62)
    const snapped = snapMidiToScale(61, 0, 'major');
    expect([60, 62]).toContain(snapped);

    // E4 (64) is already in C major
    expect(snapMidiToScale(64, 0, 'major')).toBe(64);
  });

  it('transcribes a multi-note hummed melody into clean MusicalNoteEvents', () => {
    const sr = 44100;
    const c4 = generateHarmonicTone(261.63, 0.32, sr);
    const gap = new Float32Array(Math.floor(0.08 * sr));
    const e4 = generateHarmonicTone(329.63, 0.32, sr);
    const g4 = generateHarmonicTone(392.0, 0.36, sr);

    const total = new Float32Array(c4.length + gap.length + e4.length + gap.length + g4.length);
    let offset = 0;
    for (const part of [c4, gap, e4, gap, g4]) {
      total.set(part, offset);
      offset += part.length;
    }

    const notes = transcribeMelodyFromPcm(total, sr, {
      rootPitchClass: 0,
      scale: 'major',
      quantizeBpm: null,
    });

    expect(notes.length).toBe(3);
    expect(notes.map((n) => n.noteName)).toEqual(['C4', 'E4', 'G4']);
  });

  it('detects percussive onsets and differentiates low kick vs high hi-hat bursts', () => {
    const sr = 44100;
    const total = new Float32Array(Math.floor(1.5 * sr));

    // Low 75Hz kick thump at t = 0.1s
    const kickStart = Math.floor(0.1 * sr);
    for (let i = 0; i < Math.floor(0.08 * sr); i++) {
      const env = Math.exp(-i / (sr * 0.025));
      total[kickStart + i] = env * Math.sin(2 * Math.PI * 75 * (i / sr)) * 0.9;
    }

    // Crisp high-frequency hi-hat burst at t = 0.6s (alternating high-freq energy)
    const hatStart = Math.floor(0.6 * sr);
    for (let i = 0; i < Math.floor(0.05 * sr); i++) {
      const env = Math.exp(-i / (sr * 0.015));
      total[hatStart + i] = env * Math.sin(2 * Math.PI * 6200 * (i / sr)) * 0.8;
    }

    const { hits, steps } = transcribeRhythmFromPcm(total, sr, 120);
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(hits[0].role).toBe('kick');
    expect(hits[1].role).toBe('hihatClosed');
    expect(steps[0].some(Boolean)).toBe(true);
    expect(steps[3].some(Boolean)).toBe(true);
  });
});
