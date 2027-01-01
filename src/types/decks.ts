import type { DeckId } from './studio';

export interface DeckMeta {
  id: DeckId;
  fingers: 1 | 2 | 3 | 4;
  title: string;
  uppercaseTitle: string;
  subtitle: string;
  color: string;
}

export const STUDIO_DECKS: DeckMeta[] = [
  {
    id: 'beats',
    fingers: 1,
    title: 'Beats',
    uppercaseTitle: 'BEATS',
    subtitle: 'Kick · Snare · Hi-Hat · Clap',
    color: '#5ceeff',
  },
  {
    id: 'bass',
    fingers: 2,
    title: 'Bass',
    uppercaseTitle: 'BASS',
    subtitle: 'Líneas de bajo real muestreado',
    color: '#f59e42',
  },
  {
    id: 'melody',
    fingers: 3,
    title: 'Melody',
    uppercaseTitle: 'MELODY',
    subtitle: 'Acordes reales y Mic → Instrumento',
    color: '#a78bfa',
  },
  {
    id: 'fx',
    fingers: 4,
    title: 'FX',
    uppercaseTitle: 'FX',
    subtitle: 'Filtro DJ · Delay · Reverb en el aire',
    color: '#34d399',
  },
];
