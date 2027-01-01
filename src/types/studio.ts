export type DeckId = 'beats' | 'bass' | 'melody' | 'fx';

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
  steps: boolean[][];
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
  filterPosition: number;
  filterResonance: number;
  delayMix: number;
  delayFeedback: number;
  delayDivision: '1/8' | '1/4' | '3/16';
  reverbMix: number;
  masterVolume: number;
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
  x: number; // 0..1 mirrored screen X (pinch / index midpoint)
  y: number; // 0..1 screen Y
  isPinching: boolean;
  pinchDistance: number;
  isOpenPalm: boolean;
  isFist: boolean;
  extendedFingers: number;
  downwardVelocity: number;
  horizontalVelocity: number;
  hoveredPadIndex: number | null; // 0..3 quadrant pads, or -1 for center LOOP ring
}

export interface PinchRipple {
  id: number;
  x: number; // 0..1
  y: number; // 0..1
  color: string;
  startedAt: number;
}

export interface GestureEvent {
  type:
    | 'swipe-left'
    | 'swipe-right'
    | 'pad-hit'
    | 'loop-toggle'
    | 'mode-select'
    | 'fx-update';
  padIndex?: number;
  mode?: DeckId;
  velocity?: number;
  x?: number;
  y?: number;
  fxX?: number;
  fxY?: number;
  timestamp: number;
}

export interface EngineLoadStatus {
  drumKitId: string;
  drumKitReady: boolean;
  drumKitProgress: number;
  bassInstrumentId: string;
  bassReady: boolean;
  instrumentId: string;
  instrumentReady: boolean;
  instrumentProgress: number;
  error: string | null;
}
