import { useRef } from 'react';
import {
  Disc3,
  Download,
  Music2,
  RotateCcw,
  Sliders,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DjFxState,
  MusicalNoteEvent,
  RecordedClip,
  TrackMixerState,
} from '../types/studio';

interface MixerLooperDeckProps {
  fx: DjFxState;
  onChangeFx: (patch: Partial<DjFxState>) => void;
  onResetFx: () => void;
  mixer: TrackMixerState;
  onChangeMixer: (patch: Partial<TrackMixerState>) => void;
  melodyLoopNotes: MusicalNoteEvent[];
  melodyLoopInstrumentName: string;
  melodyLoopEnabled: boolean;
  onToggleMelodyLoop: () => void;
  isRecordingSession: boolean;
  onToggleSessionRecord: () => void;
  recordings: RecordedClip[];
  cameraEnabled: boolean;
}

export function MixerLooperDeck({
  fx,
  onChangeFx,
  onResetFx,
  mixer,
  onChangeMixer,
  melodyLoopNotes,
  melodyLoopInstrumentName,
  melodyLoopEnabled,
  onToggleMelodyLoop,
  isRecordingSession,
  onToggleSessionRecord,
  recordings,
  cameraEnabled,
}: MixerLooperDeckProps) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const normX = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const normY = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    onChangeFx({
      filterPosition: Number((normX * 2 - 1).toFixed(2)),
      delayMix: Number((normY * 0.55).toFixed(2)),
      reverbMix: Number((normY * 0.65).toFixed(2)),
    });
  };

  const puckLeftPct = ((fx.filterPosition + 1) / 2) * 100;
  const puckTopPct = (1 - Math.min(1, fx.reverbMix / 0.65)) * 100;

  const filterLabel =
    Math.abs(fx.filterPosition) < 0.06
      ? 'NEUTRAL (BYPASS)'
      : fx.filterPosition < 0
      ? `LPF ${Math.round(140 * Math.pow(18000 / 140, 1 + fx.filterPosition))} Hz`
      : `HPF ${Math.round(60 * Math.pow(5200 / 60, fx.filterPosition))} Hz`;

  return (
    <div className="deck-container">
      <div className="two-col-grid">
        {/* Gesture-Controlled DJ XY FX Surface */}
        <section className="hw-panel" aria-label="Superficie XY de efectos DJ">
          <div className="panel-header">
            <div>
              <h2 className="panel-heading">Superficie DJ FX (Filtro + Eco + Reverb)</h2>
              <p className="panel-meta">
                {cameraEnabled
                  ? 'CÁMARA ACTIVA: Mueve tu palma abierta o haz pinch en el aire para barrer el filtro DJ y la reverb en vivo.'
                  : 'Arrastra el punto XY para barrer el filtro DJ (Low-Pass / High-Pass) y abrir Reverb/Delay sincronizado.'}
              </p>
            </div>
            <button
              id="btn-reset-fx"
              type="button"
              className="hw-btn compact"
              onClick={onResetFx}
            >
              <RotateCcw size={13} />
              Reset FX
            </button>
          </div>

          <div
            ref={padRef}
            id="dj-xy-fx-pad"
            className="xy-pad"
            onPointerDown={(e) => {
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              updateFromPointer(e.clientX, e.clientY);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
            }}
          >
            <div className="xy-axis-h" />
            <div className="xy-axis-v" />
            <span className="xy-corner-label" style={{ left: 10, top: 8 }}>
              LOW-PASS + SPACE FX
            </span>
            <span className="xy-corner-label" style={{ right: 10, top: 8 }}>
              HIGH-PASS + SPACE FX
            </span>
            <span className="xy-corner-label" style={{ left: 10, bottom: 8 }}>
              LOW-PASS DRY
            </span>
            <span className="xy-corner-label" style={{ right: 10, bottom: 8 }}>
              HIGH-PASS DRY
            </span>

            <div
              className="xy-puck"
              style={{
                left: `${Math.max(4, Math.min(96, puckLeftPct))}%`,
                top: `${Math.max(6, Math.min(94, puckTopPct))}%`,
              }}
            />
          </div>

          <div className="control-row">
            <div className="control-box">
              <div className="control-box-top">
                <span>FILTRO DJ</span>
                <span style={{ color: 'var(--accent-amber)' }}>{filterLabel}</span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={-1}
                max={1}
                step={0.01}
                value={fx.filterPosition}
                onChange={(e) => onChangeFx({ filterPosition: Number(e.target.value) })}
              />
            </div>

            <div className="control-box">
              <div className="control-box-top">
                <span>RESONANCIA Q</span>
                <span>{fx.filterResonance.toFixed(1)}</span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={0.7}
                max={10}
                step={0.1}
                value={fx.filterResonance}
                onChange={(e) => onChangeFx({ filterResonance: Number(e.target.value) })}
              />
            </div>

            <div className="control-box">
              <div className="control-box-top">
                <span>DELAY SYNC</span>
                <span>{Math.round(fx.delayMix * 100)}%</span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="range"
                  className="range-slider"
                  min={0}
                  max={0.7}
                  step={0.01}
                  value={fx.delayMix}
                  onChange={(e) => onChangeFx({ delayMix: Number(e.target.value) })}
                />
                <select
                  className="hw-select"
                  value={fx.delayDivision}
                  onChange={(e) =>
                    onChangeFx({
                      delayDivision: e.target.value as DjFxState['delayDivision'],
                    })
                  }
                  aria-label="Subdivisión del delay"
                >
                  <option value="1/8">1/8</option>
                  <option value="3/16">3/16</option>
                  <option value="1/4">1/4</option>
                </select>
              </div>
            </div>

            <div className="control-box">
              <div className="control-box-top">
                <span>STUDIO REVERB</span>
                <span>{Math.round(fx.reverbMix * 100)}%</span>
              </div>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={0.75}
                step={0.01}
                value={fx.reverbMix}
                onChange={(e) => onChangeFx({ reverbMix: Number(e.target.value) })}
              />
            </div>
          </div>
        </section>

        {/* Stem Mixer & Loop Station */}
        <section className="hw-panel" aria-label="Mezclador de canales y looper">
          <div className="panel-header">
            <div>
              <h2 className="panel-heading">Mezclador de Canales (Stems)</h2>
              <p className="panel-meta">
                Controla batería real, instrumento melódico en loop, tus samples propios y volumen maestro.
              </p>
            </div>
            <Sliders size={16} color="#9ba3ae" />
          </div>

          <div className="fader-rack">
            <div className="channel-strip">
              <span className="channel-title">DRUMS</span>
              <span className="channel-val">{Math.round(mixer.drumsVolume * 100)}%</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={1.2}
                step={0.02}
                value={mixer.drumsVolume}
                onChange={(e) => onChangeMixer({ drumsVolume: Number(e.target.value) })}
              />
              <button
                type="button"
                className={`hw-btn compact ${mixer.drumsMuted ? 'is-active-crimson' : ''}`}
                onClick={() => onChangeMixer({ drumsMuted: !mixer.drumsMuted })}
              >
                {mixer.drumsMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                {mixer.drumsMuted ? 'MUTE' : 'ON'}
              </button>
            </div>

            <div className="channel-strip">
              <span className="channel-title">MELODÍA</span>
              <span className="channel-val">{Math.round(mixer.melodyVolume * 100)}%</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={1.2}
                step={0.02}
                value={mixer.melodyVolume}
                onChange={(e) => onChangeMixer({ melodyVolume: Number(e.target.value) })}
              />
              <button
                type="button"
                className={`hw-btn compact ${mixer.melodyMuted ? 'is-active-crimson' : ''}`}
                onClick={() => onChangeMixer({ melodyMuted: !mixer.melodyMuted })}
              >
                {mixer.melodyMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                {mixer.melodyMuted ? 'MUTE' : 'ON'}
              </button>
            </div>

            <div className="channel-strip">
              <span className="channel-title">SAMPLER</span>
              <span className="channel-val">{Math.round(mixer.samplerVolume * 100)}%</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={1.2}
                step={0.02}
                value={mixer.samplerVolume}
                onChange={(e) => onChangeMixer({ samplerVolume: Number(e.target.value) })}
              />
              <button
                type="button"
                className={`hw-btn compact ${mixer.samplerMuted ? 'is-active-crimson' : ''}`}
                onClick={() => onChangeMixer({ samplerMuted: !mixer.samplerMuted })}
              >
                {mixer.samplerMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                {mixer.samplerMuted ? 'MUTE' : 'ON'}
              </button>
            </div>

            <div className="channel-strip">
              <span className="channel-title">MASTER</span>
              <span className="channel-val">{Math.round(fx.masterVolume * 100)}%</span>
              <input
                type="range"
                className="range-slider"
                min={0}
                max={1.25}
                step={0.02}
                value={fx.masterVolume}
                onChange={(e) => onChangeFx({ masterVolume: Number(e.target.value) })}
              />
              <span className="section-label">LIMITER ON</span>
            </div>
          </div>

          {/* Synced Melodic Loop Slot */}
          <div className="control-box" style={{ marginTop: 14 }}>
            <div className="panel-header" style={{ marginBottom: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Music2 size={16} color="#25c47f" />
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                    Loop Melódico Sincronizado ({melodyLoopInstrumentName})
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {melodyLoopNotes.length > 0
                      ? `${melodyLoopNotes.length} notas cargadas desde Mic → Instrumento`
                      : 'Graba o carga una melodía en el Deck 03 para dispararla en loop aquí'}
                  </div>
                </div>
              </div>
              <button
                id="btn-toggle-melody-loop"
                type="button"
                className={`hw-btn compact ${melodyLoopEnabled ? 'is-active-emerald' : ''}`}
                disabled={melodyLoopNotes.length === 0}
                onClick={onToggleMelodyLoop}
              >
                {melodyLoopEnabled ? 'LOOP ACTIVO' : 'ACTIVAR LOOP'}
              </button>
            </div>
          </div>

          {/* Master WAV Session Recorder */}
          <div className="control-box" style={{ marginTop: 12 }}>
            <div className="panel-header" style={{ marginBottom: 4 }}>
              <div>
                <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                  Grabadora de Sesión Maestra (WAV 16-bit)
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Captura todo lo que produzcas (baterías, efectos DJ, melodías adaptadas y tus pads) en audio sin pérdida.
                </div>
              </div>
              <button
                id="btn-mixer-rec-wav"
                type="button"
                className={`hw-btn compact ${isRecordingSession ? 'is-active-crimson' : 'is-active-amber'}`}
                onClick={onToggleSessionRecord}
              >
                {isRecordingSession ? <Square size={12} /> : <Disc3 size={14} />}
                {isRecordingSession ? 'Detener y Guardar' : 'Grabar Mezcla'}
              </button>
            </div>

            {recordings.length > 0 && (
              <div className="recordings-list">
                {recordings.map((rec) => (
                  <div key={rec.id} className="recording-row">
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>{rec.name}</div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        {rec.durationSec.toFixed(1)}s · {rec.createdAt}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {rec.blobUrl && (
                        <>
                          <audio controls src={rec.blobUrl} style={{ height: 30, maxWidth: 190 }} />
                          <a
                            href={rec.blobUrl}
                            download={`${rec.name.replace(/\s+/g, '-').toLowerCase()}.wav`}
                            className="hw-btn compact"
                            style={{ textDecoration: 'none' }}
                          >
                            <Download size={13} />
                            WAV
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
