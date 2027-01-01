import { useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, Upload } from 'lucide-react';
import type {
  CustomSamplePad,
  EngineLoadStatus,
  MelodicInstrumentDefinition,
} from '../types/studio';
import { REAL_MELODIC_INSTRUMENTS } from '../audio/soundCatalog';
import { audioEngine } from '../audio/audioEngine';
import { MicrophoneRecorder } from '../audio/micRecorder';

const KEYBOARD_NOTES: Array<{ midi: number; label: string; black: boolean }> = [
  { midi: 48, label: 'C3', black: false },
  { midi: 49, label: 'C#', black: true },
  { midi: 50, label: 'D3', black: false },
  { midi: 51, label: 'D#', black: true },
  { midi: 52, label: 'E3', black: false },
  { midi: 53, label: 'F3', black: false },
  { midi: 54, label: 'F#', black: true },
  { midi: 55, label: 'G3', black: false },
  { midi: 56, label: 'G#', black: true },
  { midi: 57, label: 'A3', black: false },
  { midi: 58, label: 'A#', black: true },
  { midi: 59, label: 'B3', black: false },
  { midi: 60, label: 'C4', black: false },
  { midi: 61, label: 'C#', black: true },
  { midi: 62, label: 'D4', black: false },
  { midi: 63, label: 'D#', black: true },
  { midi: 64, label: 'E4', black: false },
  { midi: 65, label: 'F4', black: false },
  { midi: 66, label: 'F#', black: true },
  { midi: 67, label: 'G4', black: false },
  { midi: 68, label: 'G#', black: true },
  { midi: 69, label: 'A4', black: false },
  { midi: 70, label: 'A#', black: true },
  { midi: 71, label: 'B4', black: false },
];

const CATEGORIES: Array<'Todos' | MelodicInstrumentDefinition['category']> = [
  'Todos',
  'Teclados',
  'Cuerdas y Guitarras',
  'Bajos',
  'Vientos',
  'Percusión Melódica',
  'Sintetizadores',
];

interface SoundLibraryDeckProps {
  selectedInstrumentId: string;
  onSelectInstrument: (id: string) => void;
  engineStatus: EngineLoadStatus;
  customPads: CustomSamplePad[];
  onUploadSampleToPad: (padIndex: number, file: File) => Promise<void>;
  onRecordMicToPad: (padIndex: number, buffer: AudioBuffer, label: string) => void;
  onTriggerCustomPad: (padIndex: number) => void;
  onUpdateCustomPad: (padIndex: number, patch: Partial<CustomSamplePad>) => void;
  onClearCustomPad: (padIndex: number) => void;
}

export function SoundLibraryDeck({
  selectedInstrumentId,
  onSelectInstrument,
  engineStatus,
  customPads,
  onUploadSampleToPad,
  onRecordMicToPad,
  onTriggerCustomPad,
  onUpdateCustomPad,
  onClearCustomPad,
}: SoundLibraryDeckProps) {
  const [selectedCategory, setSelectedCategory] = useState<(typeof CATEGORIES)[number]>('Todos');
  const [pressedMidi, setPressedMidi] = useState<number | null>(null);
  const [recordingPadId, setRecordingPadId] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const padRecorderRef = useRef<MicrophoneRecorder>(new MicrophoneRecorder());

  const filteredInstruments =
    selectedCategory === 'Todos'
      ? REAL_MELODIC_INSTRUMENTS
      : REAL_MELODIC_INSTRUMENTS.filter((i) => i.category === selectedCategory);

  const activeInstDef =
    REAL_MELODIC_INSTRUMENTS.find((i) => i.id === selectedInstrumentId) ??
    REAL_MELODIC_INSTRUMENTS[0];

  const handlePlayKey = (midi: number) => {
    setPressedMidi(midi);
    audioEngine.playMelodicNote(midi, { velocity: 102, durationSec: 0.9 });
    window.setTimeout(() => {
      setPressedMidi((cur) => (cur === midi ? null : cur));
    }, 180);
  };

  const handleTogglePadMicRecord = async (padIndex: number) => {
    setUploadError(null);
    const recorder = padRecorderRef.current;

    if (recordingPadId === padIndex && recorder.isRecording()) {
      const res = recorder.stop();
      setRecordingPadId(null);
      if (res && res.durationSec > 0.08) {
        onRecordMicToPad(padIndex, res.audioBuffer, `Mic Sample #${padIndex + 1}`);
      }
      return;
    }

    if (recorder.isRecording()) {
      recorder.stop();
    }

    try {
      await recorder.start();
      setRecordingPadId(padIndex);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error de micrófono';
      setUploadError(`No se pudo grabar en el pad: ${msg}`);
    }
  };

  const handleFilePick = async (padIndex: number, fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setUploadError(null);
    try {
      await onUploadSampleToPad(padIndex, file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Formato no soportado';
      setUploadError(`No se pudo decodificar "${file.name}": ${msg}`);
    }
  };

  return (
    <div className="deck-container">
      {/* Real Multi-Sampled Instrument Audition Stage */}
      <section className="hw-panel" aria-label="Explorador de instrumentos muestreados reales">
        <div className="panel-header">
          <div>
            <h2 className="panel-heading">
              Biblioteca de Instrumentos Reales · {activeInstDef.name}
            </h2>
            <p className="panel-meta">
              Audiciona en tiempo real cualquier instrumento muestreado (Steinway, Wurlitzer, SoundFonts MusyngKite) usando el teclado inferior.
            </p>
          </div>
          <span className="section-label">
            {engineStatus.instrumentReady
              ? 'MULTI-SAMPLE LISTO'
              : `CARGANDO ${engineStatus.instrumentProgress}%`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`hw-btn compact ${selectedCategory === cat ? 'is-active-amber' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="keyboard-strip" role="group" aria-label="Teclado musical de audición">
          {KEYBOARD_NOTES.map((key) => (
            <button
              key={key.midi}
              type="button"
              className={`${key.black ? 'black-key' : 'white-key'} ${
                pressedMidi === key.midi ? 'is-pressed' : ''
              }`}
              onPointerDown={() => handlePlayKey(key.midi)}
            >
              {key.label}
            </button>
          ))}
        </div>

        <div className="instrument-grid" style={{ marginTop: 14 }}>
          {filteredInstruments.map((inst) => (
            <button
              key={inst.id}
              type="button"
              className={`instrument-card ${inst.id === selectedInstrumentId ? 'is-selected' : ''}`}
              onClick={() => {
                onSelectInstrument(inst.id);
                void audioEngine.loadMelodicInstrument(inst.id).then(() => {
                  audioEngine.playMelodicNote(60, { durationSec: 0.7, velocity: 98 });
                });
              }}
            >
              <span className="instrument-card-cat">{inst.category}</span>
              <span className="instrument-card-name">{inst.name}</span>
              <span className="instrument-card-desc">{inst.description}</span>
            </button>
          ))}
        </div>
      </section>

      {/* 8 Custom User Sampler Pads (.WAV / .MP3 / Direct Mic Capture) */}
      <section className="hw-panel" aria-label="Sampler personalizado de archivos y micrófono">
        <div className="panel-header">
          <div>
            <h2 className="panel-heading">Custom Sampler (Tus .WAV / .MP3 o Grabación Directa)</h2>
            <p className="panel-meta">
              Importa tus propios packs de samples reales (.wav, .mp3, .ogg) o graba sonidos reales del entorno con el micrófono y dispáralos con gestos.
            </p>
          </div>
          <span className="section-label">8 SLOTS · GESTURE READY</span>
        </div>

        {uploadError && (
          <div className="error-banner" style={{ marginBottom: 12 }}>
            {uploadError}
          </div>
        )}

        <div className="custom-pads-grid">
          {customPads.map((pad) => {
            const isRec = recordingPadId === pad.id;
            return (
              <div
                key={pad.id}
                className={`custom-pad-card ${pad.audioBuffer ? 'has-sample' : ''}`}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFilePick(pad.id, e.dataTransfer.files);
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="section-label">PAD #{pad.id + 1}</span>
                  <span style={{ fontSize: '0.68rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                    {pad.audioBuffer ? `${pad.durationSec.toFixed(2)}s` : 'VACÍO'}
                  </span>
                </div>

                <div style={{ fontSize: '0.84rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {pad.name}
                </div>

                <div className="waveform-bars" aria-hidden="true">
                  {(pad.waveformPeaks.length
                    ? pad.waveformPeaks.slice(0, 24)
                    : Array.from({ length: 24 }, () => 0.1)
                  ).map((peak, idx) => (
                    <div
                      key={idx}
                      className="waveform-bar"
                      style={{
                        height: `${Math.round(peak * 100)}%`,
                        opacity: pad.audioBuffer ? 0.92 : 0.2,
                      }}
                    />
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`hw-btn compact ${pad.audioBuffer ? 'is-active-emerald' : ''}`}
                    disabled={!pad.audioBuffer}
                    onClick={() => onTriggerCustomPad(pad.id)}
                    style={{ flex: 1 }}
                  >
                    <Play size={12} />
                    Play
                  </button>

                  <label className="hw-btn compact" title="Cargar archivo .wav/.mp3/.ogg">
                    <Upload size={12} />
                    <input
                      type="file"
                      accept="audio/*"
                      style={{ display: 'none' }}
                      onChange={(e) => void handleFilePick(pad.id, e.target.files)}
                    />
                  </label>

                  <button
                    type="button"
                    className={`hw-btn compact ${isRec ? 'is-active-crimson' : ''}`}
                    onClick={() => void handleTogglePadMicRecord(pad.id)}
                    title="Grabar directamente del micrófono en este pad"
                  >
                    {isRec ? <Square size={11} /> : <Mic size={12} />}
                  </button>

                  {pad.audioBuffer && (
                    <button
                      type="button"
                      className="hw-btn compact"
                      onClick={() => onClearCustomPad(pad.id)}
                      title="Vaciar pad"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>

                {pad.audioBuffer && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div className="control-box-top">
                      <span>PITCH</span>
                      <span>{pad.playbackRate.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      className="range-slider"
                      min={0.5}
                      max={1.75}
                      step={0.05}
                      value={pad.playbackRate}
                      onChange={(e) =>
                        onUpdateCustomPad(pad.id, { playbackRate: Number(e.target.value) })
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
