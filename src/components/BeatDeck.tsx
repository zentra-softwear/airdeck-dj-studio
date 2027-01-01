import { Eraser, Layers, Sparkles } from 'lucide-react';
import type {
  DrumPadConfig,
  EngineLoadStatus,
  HandCursorState,
} from '../types/studio';
import { REAL_DRUM_KITS } from '../audio/soundCatalog';
import { GROOVE_PRESETS } from '../audio/presets';

interface BeatDeckProps {
  pads: DrumPadConfig[];
  selectedKitId: string;
  onSelectKit: (kitId: string) => void;
  engineStatus: EngineLoadStatus;
  activePadFlashes: Record<number, boolean>;
  onTriggerPad: (padIndex: number, velocity?: number) => void;
  pattern: boolean[][];
  onToggleStep: (padIndex: number, stepIndex: number) => void;
  onLoadPreset: (presetId: string) => void;
  onClearPattern: () => void;
  currentStep: number;
  isPlaying: boolean;
  isOverdubbing: boolean;
  handCursors: HandCursorState[];
  isActiveDeck: boolean;
}

export function BeatDeck({
  pads,
  selectedKitId,
  onSelectKit,
  engineStatus,
  activePadFlashes,
  onTriggerPad,
  pattern,
  onToggleStep,
  onLoadPreset,
  onClearPattern,
  currentStep,
  isPlaying,
  isOverdubbing,
  handCursors,
  isActiveDeck,
}: BeatDeckProps) {
  const hoveredPads = new Set<number>();
  if (isActiveDeck) {
    handCursors.forEach((cur) => {
      if (cur.hoveredPadIndex !== null) hoveredPads.add(cur.hoveredPadIndex);
    });
  }

  return (
    <div className="deck-container">
      {/* Real Hardware Drum Kit Selector */}
      <section className="hw-panel" aria-label="Selector de kits de batería reales">
        <div className="panel-header">
          <div>
            <h2 className="panel-heading">Kits de Batería Reales (Muestreados)</h2>
            <p className="panel-meta">
              Samples grabados de cajas de ritmo reales — golpea los pads con gestos en cámara (pinch o golpe descendente), teclado A–K o clic.
            </p>
          </div>
          <span className="section-label">
            {engineStatus.drumKitReady
              ? `ACTIVO: ${selectedKitId}`
              : `CARGANDO SAMPLES ${engineStatus.drumKitProgress}%`}
          </span>
        </div>

        <div className="kit-selector-row">
          {REAL_DRUM_KITS.map((kit) => {
            const selected = kit.id === selectedKitId;
            return (
              <button
                key={kit.id}
                id={`btn-kit-${kit.id.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
                type="button"
                className={`kit-chip ${selected ? 'is-selected' : ''}`}
                onClick={() => onSelectKit(kit.id)}
              >
                <span className="kit-chip-name">{kit.name}</span>
                <span className="kit-chip-sub">
                  {kit.era} · {kit.character}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 8 Tactile Air-Drumming Beat Pads */}
      <section className="hw-panel" aria-label="Pads de batería por gestos">
        <div className="panel-header">
          <div>
            <h2 className="panel-heading">Air-Drumming Beat Pads</h2>
            <p className="panel-meta">
              {isOverdubbing
                ? 'OVERDUB ACTIVO: Cada pad que toques ahora se graba en vivo sobre el paso actual del loop.'
                : 'Usa el gesto Pinch (pulgar + índice) o baja la mano con impulso sobre un pad para disparar beats.'}
            </p>
          </div>
          <span className="section-label">4×2 CAMERA ZONE</span>
        </div>

        <div className="pads-grid">
          {pads.map((pad) => {
            const isTriggered = Boolean(activePadFlashes[pad.id]);
            const isHoveredByHand = hoveredPads.has(pad.id);
            return (
              <button
                key={pad.id}
                id={`drum-pad-${pad.id}`}
                type="button"
                className={`drum-pad accent-${pad.accent} ${
                  isTriggered ? 'is-triggered' : ''
                } ${isHoveredByHand ? 'is-hovered-hand' : ''}`}
                onPointerDown={() => onTriggerPad(pad.id, 0.94)}
              >
                <div className="pad-top-row">
                  <span className="pad-led" aria-hidden="true" />
                  <span className="pad-keycap">{pad.keyBind}</span>
                </div>
                <div>
                  <div className="pad-label">{pad.label}</div>
                  <div className="pad-sample-tag">sample: {pad.sampleName}</div>
                </div>
              </button>
            );
          })}

          {isActiveDeck &&
            handCursors.map((cur) => (
              <div
                key={cur.handIndex}
                className={`hand-reticle ${cur.isPinching ? 'is-pinching' : ''}`}
                style={{
                  left: `${Math.max(4, Math.min(96, cur.x * 100))}%`,
                  top: `${Math.max(6, Math.min(94, cur.y * 100))}%`,
                }}
                aria-hidden="true"
              />
            ))}
        </div>
      </section>

      {/* 16-Step Live Groove Sequencer */}
      <section className="hw-panel" aria-label="Secuenciador de 16 pasos">
        <div className="panel-header">
          <div>
            <h2 className="panel-heading">Secuenciador de Ritmos · 16 Pasos</h2>
            <p className="panel-meta">
              Programa o graba loops en vivo con OVERDUB y cambia de kit en caliente sin perder el groove.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Sparkles size={14} color="#f07427" />
            {GROOVE_PRESETS.filter((g) => g.id !== 'empty').map((preset) => (
              <button
                key={preset.id}
                id={`btn-preset-${preset.id}`}
                type="button"
                className="hw-btn compact"
                onClick={() => onLoadPreset(preset.id)}
              >
                {preset.name}
              </button>
            ))}
            <button
              id="btn-clear-pattern"
              type="button"
              className="hw-btn compact"
              onClick={onClearPattern}
              title="Limpiar todos los pasos"
            >
              <Eraser size={13} />
              Limpiar
            </button>
          </div>
        </div>

        <div className="sequencer-scroll">
          <div className="sequencer-table">
            {pads.map((pad, rowIdx) => (
              <div key={pad.id} className="seq-row">
                <button
                  type="button"
                  className="seq-row-label"
                  onClick={() => onTriggerPad(pad.id, 0.9)}
                >
                  <Layers size={11} />
                  <span>{pad.shortLabel}</span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.64rem' }}>
                    {pad.keyBind}
                  </span>
                </button>
                {Array.from({ length: 16 }).map((_, stepIdx) => {
                  const isOn = pattern[rowIdx]?.[stepIdx] ?? false;
                  const isPlayhead = isPlaying && currentStep === stepIdx;
                  const isBeatGroup = Math.floor(stepIdx / 4) % 2 === 1;
                  return (
                    <button
                      key={stepIdx}
                      type="button"
                      aria-label={`${pad.label} paso ${stepIdx + 1}`}
                      className={`seq-step ${isBeatGroup ? 'is-beat-group' : ''} ${
                        isOn ? `is-on row-${pad.accent}` : ''
                      } ${isPlayhead ? 'is-playhead' : ''}`}
                      onClick={() => onToggleStep(rowIdx, stepIdx)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
