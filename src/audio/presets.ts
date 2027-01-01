import type { GroovePreset, MusicalNoteEvent } from '../types/studio';

const p = (pattern: string): boolean[] =>
  pattern
    .replace(/\s+/g, '')
    .split('')
    .slice(0, 16)
    .map((ch) => ch === 'x' || ch === 'X');

/**
 * 8 rows correspond to canonical pads:
 * 0: Kick, 1: Snare, 2: Clap, 3: Closed Hat, 4: Open Hat, 5: Tom Low, 6: Tom Mid, 7: Perc/Cowbell
 */
export const GROOVE_PRESETS: GroovePreset[] = [
  {
    id: 'boom-bap',
    name: 'Boom Bap 90s',
    genre: 'Hip-Hop',
    bpm: 92,
    recommendedKitId: 'TR-808',
    steps: [
      p('x... .... ..x. ....'), // Kick
      p('.... x... .... x...'), // Snare
      p('.... .... .... ..x.'), // Clap
      p('x.x. x.x. x.x. x.x.'), // Closed Hat
      p('.... .... .... ...x'), // Open Hat
      p('.... .... .... ....'), // Tom Low
      p('.... .... ...x ....'), // Tom Mid
      p('.... .... x... ....'), // Perc
    ],
  },
  {
    id: 'house-club',
    name: 'Deep House 4/4',
    genre: 'House',
    bpm: 124,
    recommendedKitId: 'LM-2',
    steps: [
      p('x... x... x... x...'), // Kick
      p('.... .... .... ....'), // Snare
      p('.... x... .... x...'), // Clap
      p('..x. ..x. ..x. ..x.'), // Closed Hat
      p('..x. .... ..x. ...x'), // Open Hat
      p('.... .... .... ..x.'), // Tom Low
      p('.... ..x. .... ....'), // Tom Mid
      p('x... ..x. .x.. ....'), // Perc
    ],
  },
  {
    id: 'trap-808',
    name: 'Trap 808 Bounce',
    genre: 'Trap',
    bpm: 140,
    recommendedKitId: 'TR-808',
    steps: [
      p('x... ..x. ..x. ....'), // Kick
      p('.... .... x... ....'), // Snare
      p('.... .... x... ..x.'), // Clap
      p('x.xx x.x. xxxx x.x.'), // Closed Hat
      p('.... ..x. .... ....'), // Open Hat
      p('.... .... .... ...x'), // Tom Low
      p('.... .... .... ....'), // Tom Mid
      p('.... x... .... ....'), // Perc
    ],
  },
  {
    id: 'dembow-latin',
    name: 'Dembow / Reggaetón',
    genre: 'Urbano',
    bpm: 96,
    recommendedKitId: 'TR-808',
    steps: [
      p('x... x... x... x...'), // Kick
      p('...x ..x. ...x ..x.'), // Snare
      p('.... .... .... ..x.'), // Clap
      p('x.x. x.x. x.x. x.x.'), // Closed Hat
      p('.... .... .... ...x'), // Open Hat
      p('.... ..x. .... ....'), // Tom Low
      p('.... .... .... ....'), // Tom Mid
      p('x..x ..x. x..x ..x.'), // Perc
    ],
  },
  {
    id: 'lofi-chill',
    name: 'Lo-Fi Study Groove',
    genre: 'Lo-Fi',
    bpm: 82,
    recommendedKitId: 'Roland CR-8000',
    steps: [
      p('x... ...x ..x. ....'), // Kick
      p('.... x... .... x..x'), // Snare
      p('.... .... .... ....'), // Clap
      p('x.x. x.x. x.x. x.x.'), // Closed Hat
      p('.... .... ...x ....'), // Open Hat
      p('.... .... .... ....'), // Tom Low
      p('.... .... .... ....'), // Tom Mid
      p('..x. .... ..x. ....'), // Perc
    ],
  },
  {
    id: 'empty',
    name: 'Patrón Vacío',
    genre: 'Custom',
    bpm: 112,
    recommendedKitId: 'TR-808',
    steps: Array.from({ length: 8 }, () => Array.from({ length: 16 }, () => false)),
  },
];

export function createEmptyPattern(): boolean[][] {
  return Array.from({ length: 8 }, () => Array.from({ length: 16 }, () => false));
}

export function createDefaultVelocities(): number[][] {
  return Array.from({ length: 8 }, () => Array.from({ length: 16 }, () => 0.88));
}

export interface DemoMelodyPreset {
  id: string;
  name: string;
  description: string;
  bpm: number;
  recommendedInstrumentId: string;
  notes: MusicalNoteEvent[];
}

export const DEMO_MELODY_PRESETS: DemoMelodyPreset[] = [
  {
    id: 'neo-soul-hook',
    name: 'Hook Neo-Soul (Cm7)',
    description: 'Frase melódica cálida ideal para probar Rhodes, Saxo o Guitarra Nylon',
    bpm: 96,
    recommendedInstrumentId: 'tenor-sax',
    notes: [
      { id: 'd1', midi: 60, noteName: 'C4', startSec: 0.0, durationSec: 0.42, velocity: 96 },
      { id: 'd2', midi: 63, noteName: 'D#4', startSec: 0.46, durationSec: 0.35, velocity: 90 },
      { id: 'd3', midi: 67, noteName: 'G4', startSec: 0.92, durationSec: 0.55, velocity: 105 },
      { id: 'd4', midi: 65, noteName: 'F4', startSec: 1.56, durationSec: 0.28, velocity: 88 },
      { id: 'd5', midi: 63, noteName: 'D#4', startSec: 1.88, durationSec: 0.45, velocity: 92 },
      { id: 'd6', midi: 62, noteName: 'D4', startSec: 2.42, durationSec: 0.32, velocity: 86 },
      { id: 'd7', midi: 60, noteName: 'C4', startSec: 2.8, durationSec: 0.72, velocity: 100 },
    ],
  },
  {
    id: 'latin-montuno',
    name: 'Motivo Latino / Caribe',
    description: 'Arpegio sincopado ideal para Piano de Cola, Marimba o Guitarra',
    bpm: 105,
    recommendedInstrumentId: 'nylon-guitar',
    notes: [
      { id: 'l1', midi: 57, noteName: 'A3', startSec: 0.0, durationSec: 0.26, velocity: 95 },
      { id: 'l2', midi: 60, noteName: 'C4', startSec: 0.28, durationSec: 0.26, velocity: 92 },
      { id: 'l3', midi: 64, noteName: 'E4', startSec: 0.57, durationSec: 0.35, velocity: 104 },
      { id: 'l4', midi: 67, noteName: 'G4', startSec: 1.0, durationSec: 0.25, velocity: 98 },
      { id: 'l5', midi: 64, noteName: 'E4', startSec: 1.28, durationSec: 0.28, velocity: 90 },
      { id: 'l6', midi: 62, noteName: 'D4', startSec: 1.65, durationSec: 0.3, velocity: 96 },
      { id: 'l7', midi: 60, noteName: 'C4', startSec: 2.0, durationSec: 0.42, velocity: 102 },
      { id: 'l8', midi: 57, noteName: 'A3', startSec: 2.5, durationSec: 0.55, velocity: 98 },
    ],
  },
  {
    id: 'funk-bassline',
    name: 'Línea de Bajo Funk',
    description: 'Groove grave ideal para Bajo Finger, Slap Bass o Synth Bass',
    bpm: 116,
    recommendedInstrumentId: 'slap-bass',
    notes: [
      { id: 'b1', midi: 52, noteName: 'E3', startSec: 0.0, durationSec: 0.24, velocity: 110 },
      { id: 'b2', midi: 52, noteName: 'E3', startSec: 0.38, durationSec: 0.18, velocity: 92 },
      { id: 'b3', midi: 55, noteName: 'G3', startSec: 0.64, durationSec: 0.24, velocity: 100 },
      { id: 'b4', midi: 57, noteName: 'A3', startSec: 0.9, durationSec: 0.3, velocity: 108 },
      { id: 'b5', midi: 59, noteName: 'B3', startSec: 1.28, durationSec: 0.22, velocity: 102 },
      { id: 'b6', midi: 57, noteName: 'A3', startSec: 1.54, durationSec: 0.2, velocity: 94 },
      { id: 'b7', midi: 55, noteName: 'G3', startSec: 1.8, durationSec: 0.24, velocity: 98 },
      { id: 'b8', midi: 52, noteName: 'E3', startSec: 2.1, durationSec: 0.45, velocity: 112 },
    ],
  },
];
