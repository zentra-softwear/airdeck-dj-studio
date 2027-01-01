import type { DeckId } from './studio';

export interface DeckMeta {
  id: DeckId;
  num: string;
  title: string;
  subtitle: string;
}

export const STUDIO_DECKS: DeckMeta[] = [
  {
    id: 'beats',
    num: '01',
    title: 'Beat Deck',
    subtitle: 'Air-Pads reales y secuenciador',
  },
  {
    id: 'mixer',
    num: '02',
    title: 'DJ Mixer & FX',
    subtitle: 'Filtros gestuales y WAV',
  },
  {
    id: 'mic',
    num: '03',
    title: 'Mic → Instrumento',
    subtitle: 'Tararea melodía o ritmo real',
  },
  {
    id: 'library',
    num: '04',
    title: 'Biblioteca & Sampler',
    subtitle: 'SoundFonts y tus .WAV/.MP3',
  },
];
