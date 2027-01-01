import type {
  CanonicalDrumRole,
  DrumKitDefinition,
  DrumPadConfig,
  MelodicInstrumentDefinition,
} from '../types/studio';

/**
 * Curated real hardware drum kits from smplr (actual recorded samples, zero synthetic oscillators).
 */
export const REAL_DRUM_KITS: DrumKitDefinition[] = [
  {
    id: 'TR-808',
    name: 'Roland TR-808',
    subtitle: 'Analog Sub & Crisp Hats',
    smplrName: 'TR-808',
    era: '1980',
    character: 'Hip-Hop · Trap · Electro · Reggaetón',
  },
  {
    id: 'LM-2',
    name: 'LinnDrum LM-2',
    subtitle: 'Punchy Acoustic-Digital',
    smplrName: 'LM-2',
    era: '1982',
    character: 'Pop · Funk · Synthwave · House',
  },
  {
    id: 'Roland CR-8000',
    name: 'Roland CR-8000',
    subtitle: 'Warm Vintage Percussion',
    smplrName: 'Roland CR-8000',
    era: '1981',
    character: 'Lo-Fi · Disco · Indie · Downtempo',
  },
  {
    id: 'MFB-512',
    name: 'MFB-512 Drumcomputer',
    subtitle: 'Tight Club Percussion',
    smplrName: 'MFB-512',
    era: '1986',
    character: 'Techno · Minimal · Breakbeat',
  },
  {
    id: 'Casio-RZ1',
    name: 'Casio RZ-1 Sampler',
    subtitle: 'Crunchy 12-Bit PCM',
    smplrName: 'Casio-RZ1',
    era: '1986',
    character: 'Boom Bap · Old-School · Jungle',
  },
];

/**
 * Curated real multi-sampled instruments using smplr (SplendidGrandPiano, ElectricPiano, Mallet,
 * and FluidR3_GM / MusyngKite SoundFont libraries).
 */
export const REAL_MELODIC_INSTRUMENTS: MelodicInstrumentDefinition[] = [
  {
    id: 'grand-piano',
    name: 'Piano de Cola (Steinway)',
    category: 'Teclados',
    engine: 'piano',
    smplrInstrument: 'SplendidGrandPiano',
    description: 'Piano de concierto muestreado por velocidad real',
  },
  {
    id: 'wurlitzer',
    name: 'Wurlitzer EP-200',
    category: 'Teclados',
    engine: 'electricPiano',
    smplrInstrument: 'WurlitzerEP200',
    description: 'Piano eléctrico cálido clásico para neo-soul y lo-fi',
  },
  {
    id: 'rhodes-ep',
    name: 'Rhodes Electric Piano',
    category: 'Teclados',
    engine: 'soundfont',
    smplrInstrument: 'electric_piano_1',
    kit: 'MusyngKite',
    description: 'Tono eléctrico aterciopelado con campanas suaves',
  },
  {
    id: 'cp80',
    name: 'Yamaha CP-80',
    category: 'Teclados',
    engine: 'electricPiano',
    smplrInstrument: 'CP80',
    description: 'Piano electroacústico brillante de estudio',
  },
  {
    id: 'nylon-guitar',
    name: 'Guitarra Acústica Nylon',
    category: 'Cuerdas y Guitarras',
    engine: 'soundfont',
    smplrInstrument: 'acoustic_guitar_nylon',
    kit: 'MusyngKite',
    description: 'Cuerdas de nylon reales ideales para melodías latinas y lo-fi',
  },
  {
    id: 'clean-guitar',
    name: 'Guitarra Eléctrica Clean',
    category: 'Cuerdas y Guitarras',
    engine: 'soundfont',
    smplrInstrument: 'electric_guitar_clean',
    kit: 'MusyngKite',
    description: 'Guitarra limpia jazz/funk con ataque definido',
  },
  {
    id: 'violin',
    name: 'Violín Solista',
    category: 'Cuerdas y Guitarras',
    engine: 'soundfont',
    smplrInstrument: 'violin',
    kit: 'MusyngKite',
    description: 'Cuerda frotada expresiva para líneas melódicas agudas',
  },
  {
    id: 'strings',
    name: 'Ensamble de Cuerdas',
    category: 'Cuerdas y Guitarras',
    engine: 'soundfont',
    smplrInstrument: 'string_ensemble_1',
    kit: 'MusyngKite',
    description: 'Sección orquestal rica para armonías cinematográficas',
  },
  {
    id: 'finger-bass',
    name: 'Bajo Eléctrico Finger',
    category: 'Bajos',
    engine: 'soundfont',
    smplrInstrument: 'electric_bass_finger',
    kit: 'MusyngKite',
    description: 'Bajo cálido tocado con dedos para groove sólido',
    defaultOctaveShift: -1,
  },
  {
    id: 'slap-bass',
    name: 'Bajo Slap Funk',
    category: 'Bajos',
    engine: 'soundfont',
    smplrInstrument: 'slap_bass_1',
    kit: 'MusyngKite',
    description: 'Ataque percusivo para líneas funk y disco',
    defaultOctaveShift: -1,
  },
  {
    id: 'tenor-sax',
    name: 'Saxofón Tenor',
    category: 'Vientos',
    engine: 'soundfont',
    smplrInstrument: 'tenor_sax',
    kit: 'MusyngKite',
    description: 'Saxofón jazz real ideal para melodías tarareadas',
  },
  {
    id: 'trumpet',
    name: 'Trompeta',
    category: 'Vientos',
    engine: 'soundfont',
    smplrInstrument: 'trumpet',
    kit: 'MusyngKite',
    description: 'Metal brillante con proyección potente',
  },
  {
    id: 'flute',
    name: 'Flauta Traversa',
    category: 'Vientos',
    engine: 'soundfont',
    smplrInstrument: 'flute',
    kit: 'MusyngKite',
    description: 'Viento madera cristalino y orgánico',
  },
  {
    id: 'vibraphone',
    name: 'Vibráfono (Mazas Suaves)',
    category: 'Percusión Melódica',
    engine: 'mallet',
    smplrInstrument: 'Vibraphone - Soft Mallets',
    description: 'Láminas metálicas resonantes grabadas en estudio',
  },
  {
    id: 'marimba',
    name: 'Marimba Real',
    category: 'Percusión Melódica',
    engine: 'soundfont',
    smplrInstrument: 'marimba',
    kit: 'MusyngKite',
    description: 'Madera resonante cálida y percusiva',
  },
  {
    id: 'kalimba',
    name: 'Kalimba Africana',
    category: 'Percusión Melódica',
    engine: 'soundfont',
    smplrInstrument: 'kalimba',
    kit: 'MusyngKite',
    description: 'Textura orgánica ideal para afro-house y chill',
  },
  {
    id: 'steel-drums',
    name: 'Steel Drums',
    category: 'Percusión Melódica',
    engine: 'soundfont',
    smplrInstrument: 'steel_drums',
    kit: 'MusyngKite',
    description: 'Percusión melódica caribeña brillante',
  },
  {
    id: 'synth-bass',
    name: 'Synth Bass Analógico',
    category: 'Sintetizadores',
    engine: 'soundfont',
    smplrInstrument: 'synth_bass_1',
    kit: 'MusyngKite',
    description: 'Bajo sintetizado con pegada electrónica',
    defaultOctaveShift: -1,
  },
  {
    id: 'synth-lead',
    name: 'Lead Sawtooth DJ',
    category: 'Sintetizadores',
    engine: 'soundfont',
    smplrInstrument: 'lead_2_sawtooth',
    kit: 'MusyngKite',
    description: 'Lead clásico para drops y hooks electrónicos',
  },
  {
    id: 'brass-section',
    name: 'Sección de Metales',
    category: 'Sintetizadores',
    engine: 'soundfont',
    smplrInstrument: 'brass_section',
    kit: 'MusyngKite',
    description: 'Golpes potentes de brass para trap, funk y salsa',
  },
];

export const DEFAULT_DRUM_PADS: DrumPadConfig[] = [
  { id: 0, role: 'kick', label: 'Kick', shortLabel: 'KCK', keyBind: 'A', sampleName: 'kick', accent: 'amber' },
  { id: 1, role: 'snare', label: 'Snare', shortLabel: 'SNR', keyBind: 'S', sampleName: 'snare', accent: 'crimson' },
  { id: 2, role: 'clap', label: 'Clap / Rim', shortLabel: 'CLP', keyBind: 'D', sampleName: 'clap', accent: 'amber' },
  { id: 3, role: 'hihatClosed', label: 'Hat Cerrado', shortLabel: 'CHH', keyBind: 'F', sampleName: 'hihat-close', accent: 'emerald' },
  { id: 4, role: 'hihatOpen', label: 'Hat Abierto', shortLabel: 'OHH', keyBind: 'G', sampleName: 'hihat-open', accent: 'emerald' },
  { id: 5, role: 'tomLow', label: 'Tom Grave', shortLabel: 'TML', keyBind: 'H', sampleName: 'tom-low', accent: 'cobalt' },
  { id: 6, role: 'tomMid', label: 'Tom Medio', shortLabel: 'TMM', keyBind: 'J', sampleName: 'tom-mid', accent: 'cobalt' },
  { id: 7, role: 'perc', label: 'Perc / Cowbell', shortLabel: 'PRC', keyBind: 'K', sampleName: 'cowbell', accent: 'crimson' },
];

/**
 * Intelligently maps the actual loaded sample/group names from any smplr DrumMachine
 * onto our 8 canonical drum pad slots so every kit plays real recorded samples.
 */
export function resolveKitPadMapping(availableGroups: string[]): DrumPadConfig[] {
  if (!availableGroups.length) return DEFAULT_DRUM_PADS;

  const lowerMap = availableGroups.map((name) => ({ original: name, lower: name.toLowerCase() }));
  const used = new Set<string>();

  const pick = (patterns: RegExp[]): string => {
    for (const pattern of patterns) {
      const match = lowerMap.find((entry) => !used.has(entry.original) && pattern.test(entry.lower));
      if (match) {
        used.add(match.original);
        return match.original;
      }
    }
    const fallbackUnused = lowerMap.find((entry) => !used.has(entry.original));
    if (fallbackUnused) {
      used.add(fallbackUnused.original);
      return fallbackUnused.original;
    }
    return availableGroups[0];
  };

  const roleMatchers: Record<CanonicalDrumRole, RegExp[]> = {
    kick: [/kick/, /\bbd\b/, /bass/],
    snare: [/snare/, /\bsd\b/],
    clap: [/clap/, /\bcp\b/, /rim/, /sidestick/, /stick/],
    hihatClosed: [/hihat.*close/, /closed.*hat/, /\bch\b/, /hh.*close/, /hat.*close/, /hihat/],
    hihatOpen: [/hihat.*open/, /open.*hat/, /\boh\b/, /hh.*open/, /crash/, /ride/, /cymbal/],
    tomLow: [/tom.*low/, /low.*tom/, /conga.*low/, /tom/],
    tomMid: [/tom.*mid/, /tom.*hi/, /mid.*tom/, /conga/, /bongo/, /tom/],
    perc: [/cowbell/, /clave/, /maraca/, /cabasa/, /tamb/, /perc/, /rim/, /cymbal/, /crash/],
  };

  return DEFAULT_DRUM_PADS.map((pad) => {
    const resolvedSample = pick(roleMatchers[pad.role]);
    const prettyName = resolvedSample
      .replace(/[-_]/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

    return {
      ...pad,
      sampleName: resolvedSample,
      label: prettyName,
    };
  });
}
