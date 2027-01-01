import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Drum,
  Mic,
  Music,
  Play,
  Plus,
  Send,
  Square,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  DetectedDrumHit,
  EngineLoadStatus,
  MusicalNoteEvent,
  ScaleType,
} from '../types/studio';
import { REAL_MELODIC_INSTRUMENTS } from '../audio/soundCatalog';
import { DEMO_MELODY_PRESETS } from '../audio/presets';
import { MicrophoneRecorder } from '../audio/micRecorder';
import {
  requantizeMelodyScale,
  transcribeMelodyFromPcm,
  transcribeRhythmFromPcm,
} from '../audio/pitchAndRhythmDsp';
import { audioEngine } from '../audio/audioEngine';

const ROOT_NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const SCALE_OPTIONS: Array<{ value: ScaleType; label: string }> = [
  { value: 'chromatic', label: 'Cromática (Libre)' },
  { value: 'minor', label: 'Menor Natural' },
  { value: 'major', label: 'Mayor' },
  { value: 'pentatonicMinor', label: 'Pentatónica Menor' },
  { value: 'pentatonicMajor', label: 'Pentatónica Mayor' },
  { value: 'dorian', label: 'Dórica (Funk/House)' },
  { value: 'phrygian', label: 'Frigia (Urbano/Latino)' },
];

interface MicToInstrumentDeckProps {
  bpm: number;
  selectedInstrumentId: string;
  onSelectInstrument: (instrumentId: string) => void;
  engineStatus: EngineLoadStatus;
  transcribedNotes: MusicalNoteEvent[];
  onChangeTranscribedNotes: (notes: MusicalNoteEvent[]) => void;
  onSendMelodyToLoop: (notes: MusicalNoteEvent[], instrumentId: string) => void;
  onApplyRhythmToBeatDeck: (steps: boolean[][]) => void;
  onSaveRawMicToCustomPad: (buffer: AudioBuffer, label: string) => void;
}

export function MicToInstrumentDeck({
  bpm,
  selectedInstrumentId,
  onSelectInstrument,
  engineStatus,
  transcribedNotes,
  onChangeTranscribedNotes,
  onSendMelodyToLoop,
  onApplyRhythmToBeatDeck,
  onSaveRawMicToCustomPad,
}: MicToInstrumentDeckProps) {
  const recorderRef = useRef<MicrophoneRecorder>(new MicrophoneRecorder());
  const rawNotesRef = useRef<MusicalNoteEvent[]>(transcribedNotes);
  const lastAudioBufferRef = useRef<AudioBuffer | null>(null);

  const [mode, setMode] = useState<'melody' | 'rhythm'>('melody');
  const [isRecording, setIsRecording] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(
    'Graba tu voz tarareando o silbando una melodía, y escúchala tocada por cualquier instrumento real.'
  );

  const [rootPitchClass, setRootPitchClass] = useState(0); // C
  const [scale, setScale] = useState<ScaleType>('minor');
  const [quantizeToBpm, setQuantizeToBpm] = useState(true);
  const [octaveShift, setOctaveShift] = useState(0);
  const [playingNoteId, setPlayingNoteId] = useState<string | null>(null);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);

  const [detectedRhythmHits, setDetectedRhythmHits] = useState<DetectedDrumHit[]>([]);
  const [detectedRhythmSteps, setDetectedRhythmSteps] = useState<boolean[][] | null>(null);
  const [hasRawMicBuffer, setHasRawMicBuffer] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  useEffect(() => {
    const recorder = recorderRef.current;
    return () => {
      if (recorder.isRecording()) {
        recorder.stop();
      }
    };
  }, []);

  const flashFeedback = (msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => setFeedbackToast(null), 2600);
  };

  const handleToggleRecord = async () => {
    setMicError(null);
    const recorder = recorderRef.current;

    if (recorder.isRecording()) {
      const result = recorder.stop();
      setIsRecording(false);
      setMicLevel(0);
      if (!result || result.durationSec < 0.25) {
        setStatusMessage('Grabación muy corta. Intenta grabar al menos 1 segundo.');
        return;
      }

      lastAudioBufferRef.current = result.audioBuffer;
      setHasRawMicBuffer(true);

      if (mode === 'melody') {
        const notes = transcribeMelodyFromPcm(result.samples, result.sampleRate, {
          rootPitchClass,
          scale,
          quantizeBpm: quantizeToBpm ? bpm : null,
        });
        rawNotesRef.current = notes;
        onChangeTranscribedNotes(notes);
        if (notes.length > 0) {
          setStatusMessage(
            `Se detectaron ${notes.length} notas en ${result.durationSec.toFixed(1)}s. Cambia de instrumento real abajo para escuchar la adaptación.`
          );
          void handlePlayMelody(notes, selectedInstrumentId);
        } else {
          setStatusMessage(
            'No se detectó una melodía clara. Tararea o silba más cerca del micrófono con notas sostenidas.'
          );
        }
      } else {
        const { hits, steps } = transcribeRhythmFromPcm(
          result.samples,
          result.sampleRate,
          bpm
        );
        setDetectedRhythmHits(hits);
        setDetectedRhythmSteps(steps);
        if (hits.length > 0) {
          setStatusMessage(
            `Se detectaron ${hits.length} golpes rítmicos (Kick / Snare / Hat). Pulsa "Aplicar al Beat Deck" para tocarlo con tu batería real.`
          );
        } else {
          setStatusMessage(
            'No se detectaron golpes rítmicos claros. Da palmadas, haz beatbox o marca el ritmo sobre la mesa.'
          );
        }
      }
      return;
    }

    try {
      audioEngine.stopScheduledMelodies();
      setIsPreviewPlaying(false);
      await recorder.start((rms) => {
        setMicLevel(rms);
      });
      setIsRecording(true);
      setStatusMessage(
        mode === 'melody'
          ? 'Grabando melodía... tararea, canta o silba ahora y pulsa detener.'
          : 'Grabando ritmo... haz beatbox, aplaude o golpea el ritmo y pulsa detener.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permiso de micrófono denegado';
      setMicError(`No se pudo acceder al micrófono: ${msg}`);
      setIsRecording(false);
    }
  };

  const handlePlayMelody = async (
    notesToPlay = transcribedNotes,
    instrumentId = selectedInstrumentId
  ) => {
    if (!notesToPlay.length) return;
    setIsPreviewPlaying(true);
    await audioEngine.playMelodySequence(notesToPlay, {
      instrumentId,
      octaveShift,
      onNoteActive: (noteId) => setPlayingNoteId(noteId),
      onFinish: () => setIsPreviewPlaying(false),
    });
  };

  const handleStopMelody = () => {
    audioEngine.stopScheduledMelodies();
    setPlayingNoteId(null);
    setIsPreviewPlaying(false);
  };

  const handleScaleChange = (nextRoot: number, nextScale: ScaleType) => {
    setRootPitchClass(nextRoot);
    setScale(nextScale);
    const source = rawNotesRef.current.length ? rawNotesRef.current : transcribedNotes;
    if (source.length > 0) {
      const adapted = requantizeMelodyScale(source, nextRoot, nextScale);
      onChangeTranscribedNotes(adapted);
    }
  };

  const handleLoadDemoMelody = (presetId: string) => {
    const preset = DEMO_MELODY_PRESETS.find((d) => d.id === presetId);
    if (!preset) return;
    rawNotesRef.current = preset.notes;
    onChangeTranscribedNotes(preset.notes);
    onSelectInstrument(preset.recommendedInstrumentId);
    setStatusMessage(`Melodía demo "${preset.name}" cargada. Prueba cambiarla a cualquier otro instrumento real.`);
    void handlePlayMelody(preset.notes, preset.recommendedInstrumentId);
  };

  const handleSwitchInstrumentAndPreview = async (instrumentId: string) => {
    onSelectInstrument(instrumentId);
    await audioEngine.loadMelodicInstrument(instrumentId);
    if (transcribedNotes.length > 0) {
      void handlePlayMelody(transcribedNotes, instrumentId);
    } else {
      audioEngine.playMelodicNote(60, { durationSec: 0.65, velocity: 96 });
    }
  };

  const handleRemoveNote = (noteId: string) => {
    const next = transcribedNotes.filter((n) => n.id !== noteId);
    rawNotesRef.current = next;
    onChangeTranscribedNotes(next);
  };

  const totalSec = transcribedNotes.reduce(
    (max, n) => Math.max(max, n.startSec + n.durationSec),
    2.5
  );
  const minMidi = transcribedNotes.length
    ? Math.min(...transcribedNotes.map((n) => n.midi)) - 2
    : 48;
  const maxMidi = transcribedNotes.length
    ? Math.max(...transcribedNotes.map((n) => n.midi)) + 2
    : 76;
  const midiSpan = Math.max(12, maxMidi - minMidi);

  return (
    <div className="deck-container">
      {/* Mic Capture & Mode Panel */}
      <section className="hw-panel" aria-label="Grabadora de micrófono a instrumento">
        <div className="panel-header">
          <div>
            <h2 className="panel-heading">Micrófono → Adaptador de Instrumento y Ritmo Real</h2>
            <p className="panel-meta">
              Graba una melodía tarareada o un ritmo con el micrófono y transfórmalo instantáneamente en un instrumento muestreado real.
            </p>
          </div>
          <div className="mode-switch" role="group" aria-label="Modo de captura">
            <button
              id="btn-mic-mode-melody"
              type="button"
              className={`mode-switch-btn ${mode === 'melody' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('melody');
                if (!isRecording) {
                  setStatusMessage(
                    'Graba tu voz tarareando o silbando una melodía, y escúchala tocada por cualquier instrumento real.'
                  );
                }
              }}
            >
              <Music size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
              Melodía → Instrumento
            </button>
            <button
              id="btn-mic-mode-rhythm"
              type="button"
              className={`mode-switch-btn ${mode === 'rhythm' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('rhythm');
                if (!isRecording) {
                  setStatusMessage(
                    'Haz beatbox, aplaude o golpea el ritmo sobre la mesa para mapearlo automáticamente a tu kit de batería real.'
                  );
                }
              }}
            >
              <Drum size={13} style={{ marginRight: 5, verticalAlign: '-2px' }} />
              Ritmo / Beatbox → Batería
            </button>
          </div>
        </div>

        {micError && (
          <div className="error-banner" style={{ marginBottom: 12 }}>
            {micError}
          </div>
        )}

        <div className="mic-capture-stage">
          {/* Left: Big Tactile Record Button + Live Input Level */}
          <div className="mic-record-box">
            <button
              id="btn-mic-record-toggle"
              type="button"
              className={`mic-big-btn ${isRecording ? 'is-recording' : ''}`}
              onClick={() => void handleToggleRecord()}
              aria-label={isRecording ? 'Detener grabación de micrófono' : 'Grabar con micrófono'}
            >
              {isRecording ? <Square size={28} fill="currentColor" /> : <Mic size={30} />}
            </button>
            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
              {isRecording ? 'GRABANDO MIC...' : mode === 'melody' ? 'GRABAR MELODÍA' : 'GRABAR RITMO'}
            </div>
            <div className="meter-bar" aria-label="Nivel de entrada del micrófono">
              <div className="meter-fill" style={{ width: `${Math.round(micLevel * 100)}%` }} />
            </div>
            <p style={{ margin: 0, fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              {statusMessage}
            </p>
            {hasRawMicBuffer && (
              <button
                type="button"
                className="hw-btn compact"
                onClick={() => {
                  if (!lastAudioBufferRef.current) return;
                  onSaveRawMicToCustomPad(
                    lastAudioBufferRef.current,
                    `Mic ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  );
                  flashFeedback('Audio guardado en el primer Custom Pad disponible (Deck 04)');
                }}
              >
                <Plus size={13} />
                Guardar Audio Crudo en Pad
              </button>
            )}
          </div>

          {/* Right: Piano Roll (Melody Mode) OR Rhythm Detection Matrix (Rhythm Mode) */}
          {mode === 'melody' ? (
            <div className="piano-roll-stage">
              <div className="panel-header" style={{ marginBottom: 4 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    id="btn-play-adapted-melody"
                    type="button"
                    className={`hw-btn compact ${isPreviewPlaying ? 'is-active-crimson' : 'is-active-emerald'}`}
                    disabled={transcribedNotes.length === 0}
                    onClick={() =>
                      isPreviewPlaying ? handleStopMelody() : void handlePlayMelody()
                    }
                  >
                    {isPreviewPlaying ? <Square size={12} /> : <Play size={12} />}
                    {isPreviewPlaying ? 'Detener' : 'Escuchar en Instrumento'}
                  </button>

                  <button
                    id="btn-send-melody-loop"
                    type="button"
                    className="hw-btn compact is-active-amber"
                    disabled={transcribedNotes.length === 0}
                    onClick={() => {
                      onSendMelodyToLoop(transcribedNotes, selectedInstrumentId);
                      flashFeedback('Melodía enviada al Loop DJ sincronizado');
                    }}
                  >
                    <Send size={12} />
                    Enviar al Loop DJ
                  </button>

                  {transcribedNotes.length > 0 && (
                    <button
                      type="button"
                      className="hw-btn compact"
                      onClick={() => {
                        rawNotesRef.current = [];
                        onChangeTranscribedNotes([]);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    className="hw-select"
                    value={rootPitchClass}
                    onChange={(e) => handleScaleChange(Number(e.target.value), scale)}
                    aria-label="Nota raíz"
                  >
                    {ROOT_NOTES.map((name, idx) => (
                      <option key={name} value={idx}>
                        Raíz: {name}
                      </option>
                    ))}
                  </select>

                  <select
                    className="hw-select"
                    value={scale}
                    onChange={(e) =>
                      handleScaleChange(rootPitchClass, e.target.value as ScaleType)
                    }
                    aria-label="Escala musical"
                  >
                    {SCALE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <select
                    className="hw-select"
                    value={octaveShift}
                    onChange={(e) => setOctaveShift(Number(e.target.value))}
                    aria-label="Octava"
                  >
                    <option value={-1}>Octava -1</option>
                    <option value={0}>Octava 0</option>
                    <option value={1}>Octava +1</option>
                  </select>

                  <button
                    type="button"
                    className={`hw-btn compact ${quantizeToBpm ? 'is-active-emerald' : ''}`}
                    onClick={() => setQuantizeToBpm((v) => !v)}
                  >
                    Quantize BPM {quantizeToBpm ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              <div className="piano-roll-canvas-wrap" aria-label="Piano roll de melodía transcrita">
                {transcribedNotes.length === 0 ? (
                  <div
                    style={{
                      height: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 10,
                      padding: 18,
                      color: 'var(--text-muted)',
                      textAlign: 'center',
                    }}
                  >
                    <span style={{ fontSize: '0.82rem' }}>
                      Aún no hay melodía grabada. Graba con el micrófono o carga una frase de prueba para probar los instrumentos reales:
                    </span>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                      {DEMO_MELODY_PRESETS.map((demo) => (
                        <button
                          key={demo.id}
                          id={`btn-demo-melody-${demo.id}`}
                          type="button"
                          className="hw-btn compact"
                          onClick={() => handleLoadDemoMelody(demo.id)}
                        >
                          <Wand2 size={12} />
                          {demo.name}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  transcribedNotes.map((note) => {
                    const leftPct = (note.startSec / totalSec) * 96 + 1;
                    const widthPct = Math.max(3.5, (note.durationSec / totalSec) * 96);
                    const topPct =
                      ((maxMidi - note.midi) / midiSpan) * 84 + 4;
                    return (
                      <button
                        key={note.id}
                        type="button"
                        className={`piano-note-bar ${
                          playingNoteId === note.id ? 'is-playing' : ''
                        }`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          top: `${topPct}%`,
                        }}
                        title={`${note.noteName} · Clic para audicionar · Doble clic para borrar`}
                        onClick={() =>
                          audioEngine.playMelodicNote(note.midi, {
                            durationSec: Math.max(0.25, note.durationSec),
                            velocity: note.velocity,
                            octaveShift,
                          })
                        }
                        onDoubleClick={() => handleRemoveNote(note.id)}
                      >
                        {note.noteName}
                      </button>
                    );
                  })
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                <span>Clic en cualquier nota para escucharla · Doble clic para eliminarla</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {DEMO_MELODY_PRESETS.map((demo) => (
                    <button
                      key={demo.id}
                      type="button"
                      className="hw-btn compact"
                      onClick={() => handleLoadDemoMelody(demo.id)}
                    >
                      Demo: {demo.name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="piano-roll-stage">
              <div className="panel-header" style={{ marginBottom: 6 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                    Detector de Golpes Percusivos (Kick / Snare / Hi-Hat)
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Separa frecuencias graves (Kick), medias (Snare) y agudas (Hat) de tu grabación al ritmo de {bpm} BPM.
                  </div>
                </div>
                <button
                  id="btn-apply-rhythm-beatdeck"
                  type="button"
                  className="hw-btn compact is-active-emerald"
                  disabled={!detectedRhythmSteps || detectedRhythmHits.length === 0}
                  onClick={() => {
                    if (!detectedRhythmSteps) return;
                    onApplyRhythmToBeatDeck(detectedRhythmSteps);
                    flashFeedback('¡Ritmo aplicado al Beat Deck con tu kit de batería real!');
                  }}
                >
                  <Check size={13} />
                  Aplicar al Beat Deck
                </button>
              </div>

              {detectedRhythmHits.length === 0 ? (
                <div
                  style={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--text-muted)',
                    fontSize: '0.8rem',
                    textAlign: 'center',
                    padding: 20,
                  }}
                >
                  Pulsa GRABAR RITMO, haz beatbox ("boom - ts - ka - ts") o golpea la mesa al pulso de {bpm} BPM.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {detectedRhythmHits.slice(0, 24).map((hit) => (
                      <span
                        key={hit.id}
                        className="gesture-badge"
                        style={{
                          color:
                            hit.role === 'kick'
                              ? 'var(--accent-amber)'
                              : hit.role === 'snare'
                              ? 'var(--accent-crimson)'
                              : 'var(--accent-emerald)',
                        }}
                      >
                        Paso {hit.step + 1} · {hit.role.toUpperCase()}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {feedbackToast && (
          <div style={{ marginTop: 10, color: 'var(--accent-emerald)', fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
            ✓ {feedbackToast}
          </div>
        )}
      </section>

      {/* Real Multi-Sampled Instrument Selector */}
      <section className="hw-panel" aria-label="Elegir instrumento real para adaptar tu melodía">
        <div className="panel-header">
          <div>
            <h2 className="panel-heading">Elige el Instrumento Real para Adaptar tu Melodía</h2>
            <p className="panel-meta">
              Cada instrumento carga muestras reales grabadas (Steinway, Wurlitzer, MusyngKite SoundFonts, Vibráfono). Haz clic en cualquiera para escuchar tu melodía adaptada al instante.
            </p>
          </div>
          <span className="section-label">
            {engineStatus.instrumentReady
              ? `CARGADO: ${
                  REAL_MELODIC_INSTRUMENTS.find((i) => i.id === selectedInstrumentId)?.name ??
                  selectedInstrumentId
                }`
              : `DESCARGANDO SAMPLES ${engineStatus.instrumentProgress}%`}
          </span>
        </div>

        <div className="instrument-grid">
          {REAL_MELODIC_INSTRUMENTS.map((inst) => {
            const selected = inst.id === selectedInstrumentId;
            return (
              <button
                key={inst.id}
                id={`btn-inst-${inst.id}`}
                type="button"
                className={`instrument-card ${selected ? 'is-selected' : ''}`}
                onClick={() => void handleSwitchInstrumentAndPreview(inst.id)}
              >
                <span className="instrument-card-cat">{inst.category}</span>
                <span className="instrument-card-name">{inst.name}</span>
                <span className="instrument-card-desc">{inst.description}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
