export type DeckId = 'beats' | 'mixer' | 'mic' | 'library';

export type CanonicalDrumRole =
  | 'kick'
  | 'snare'
  | 'clap'
  | 'hihatClosed'
  | 'hihatOpen'
  | 'tomLow'
  | 'tomMid'
  | 'perc';

export interface DrumPadConfig {
  id: number;
  role: CanonicalDrumRole;
  label: string;
  shortLabel: string;
  keyBind: string;
  sampleName: string;
  accent: 'amber' | 'emerald' | 'crimson' | 'cobalt';
}

export interface DrumKitDefinition {
  id: string;
  name: string;
  subtitle: string;
  smplrName: string;
  era: string;
  character: string;
}

export type InstrumentEngineType = 'piano' | 'electricPiano' | 'mallet' | 'soundfont';

export interface MelodicInstrumentDefinition {
  id: string;
  name: string;
  category: 'Teclados' | 'Cuerdas y Guitarras' | 'Bajos' | 'Vientos' | 'Percusión Melódica' | 'Sintetizadores';
  engine: InstrumentEngineType;
  smplrInstrument: string;
  kit?: 'MusyngKite' | 'FluidR3_GM';
  description: string;
  defaultOctaveShift?: number;
}

export interface MusicalNoteEvent {
  id: string;
  midi: number;
  noteName: string;
  startSec: number;
  durationSec: number;
  velocity: number; // 1..127
}

export interface DetectedDrumHit {
  id: string;
  role: CanonicalDrumRole;
  timeSec: number;
  step: number; // 0..15
  velocity: number; // 0..1
}

export type ScaleType =
  | 'chromatic'
  | 'major'
  | 'minor'
  | 'pentatonicMinor'
  | 'pentatonicMajor'
  | 'dorian'
  | 'phrygian';

export interface SequencerPattern {
  /** Map from pad index (0..7) to 16 booleans */
  steps: boolean[][];
  /** Velocity per step (0..1) */
  velocities: number[][];
}

export interface GroovePreset {
  id: string;
  name: string;
  genre: string;
  bpm: number;
  recommendedKitId: string;
  steps: boolean[][];
}

export interface CustomSamplePad {
  id: number;
  name: string;
  source: 'empty' | 'file' | 'mic';
  durationSec: number;
  gain: number;
  playbackRate: number;
  waveformPeaks: number[];
  audioBuffer: AudioBuffer | null;
}

export interface DjFxState {
  /** -1 = full low-pass, 0 = neutral bypass, +1 = full high-pass */
  filterPosition: number;
  filterResonance: number; // 0.5..12
  delayMix: number; // 0..0.75
  delayFeedback: number; // 0..0.75
  delayDivision: '1/8' | '1/4' | '3/16';
  reverbMix: number; // 0..0.8
  masterVolume: number; // 0..1.2
}

export interface TrackMixerState {
  drumsVolume: number;
  drumsMuted: boolean;
  melodyVolume: number;
  melodyMuted: boolean;
  samplerVolume: number;
  samplerMuted: boolean;
}

export interface RecordedClip {
  id: string;
  name: string;
  kind: 'melody' | 'session';
  createdAt: string;
  durationSec: number;
  blobUrl?: string;
  notes?: MusicalNoteEvent[];
  instrumentId?: string;
  bpm?: number;
}

export interface NormalizedPoint {
  x: number;
  y: number;
  z: number;
}

export interface HandCursorState {
  handIndex: number;
  handedness: 'Left' | 'Right';
  x: number; // 0..1 mirrored screen X
  y: number; // 0..1 screen Y
  isPinching: boolean;
  pinchDistance: number;
  isOpenPalm: boolean;
  isFist: boolean;
  downwardVelocity: number;
  horizontalVelocity: number;
  hoveredPadIndex: number | null;
}

export interface GestureEvent {
  type: 'swipe-left' | 'swipe-right' | 'pad-hit' | 'fx-update' | 'transport-toggle';
  padIndex?: number;
  velocity?: number;
  fxX?: number;
  fxY?: number;
  timestamp: number;
}

export interface EngineLoadStatus {
  drumKitId: string;
  drumKitReady: boolean;
  drumKitProgress: number;
  instrumentId: string;
  instrumentReady: boolean;
  instrumentProgress: number;
  error: string | null;
}
