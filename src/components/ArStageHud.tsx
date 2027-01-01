import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Disc3,
  Eraser,
  Library,
  Mic,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
} from 'lucide-react';
import type {
  DeckId,
  DjFxState,
  DrumPadConfig,
  EngineLoadStatus,
  GestureEvent,
  HandCursorState,
  PinchRipple,
} from '../types/studio';
import { STUDIO_DECKS } from '../types/decks';
import { REAL_DRUM_KITS, REAL_MELODIC_INSTRUMENTS } from '../audio/soundCatalog';
import { GestureRecognizer } from '../vision/gestureRecognizer';
import {
  detectHandsOnVideo,
  drawArHandOverlay,
  getHandLandmarker,
} from '../vision/handTracker';
import {
  BassWaveIcon,
  ClapIcon,
  FingerCountIcon,
  FxDialIcon,
  HiHatIcon,
  KickDrumIcon,
  MelodyChordIcon,
  SnareDrumIcon,
} from './ArIcons';

export interface ArQuadrantPad {
  quadrant: 0 | 1 | 2 | 3;
  title: string;
  subtitle: string;
  keyBind: string;
}

interface ArStageHudProps {
  activeDeck: DeckId;
  onSelectDeck: (deck: DeckId) => void;
  cameraEnabled: boolean;
  onToggleCamera: () => void;
  bpm: number;
  onChangeBpm: (bpm: number) => void;
  isPlaying: boolean;
  isOverdubbing: boolean;
  currentStep: number;
  onToggleLoopCenter: () => void;
  onTogglePlay: () => void;
  onClearLoop: () => void;
  onCycleGroove: () => void;
  selectedKitId: string;
  onSelectKit: (kitId: string) => void;
  selectedBassId: string;
  onSelectBass: (id: string) => void;
  selectedInstrumentId: string;
  onSelectInstrument: (id: string) => void;
  pads: DrumPadConfig[];
  quadrantFlashes: Record<number, boolean>;
  onTriggerQuadrant: (quadrant: 0 | 1 | 2 | 3, clientNormX?: number, clientNormY?: number) => void;
  fx: DjFxState;
  onChangeFx: (patch: Partial<DjFxState>) => void;
  onGestureEvent: (event: GestureEvent) => void;
  engineStatus: EngineLoadStatus;
  isRecordingSession: boolean;
  onToggleSessionRecord: () => void;
  onOpenDrawer: (drawer: 'mic' | 'studio' | 'mixer') => void;
  melodyLoopCount: number;
  melodyLoopEnabled: boolean;
  onToggleMelodyLoop: () => void;
}

const BASS_PADS: ArQuadrantPad[] = [
  { quadrant: 0, title: 'C2 ROOT', subtitle: 'Sub Grave', keyBind: 'A' },
  { quadrant: 1, title: 'D#2 MIN', subtitle: 'Tercera Menor', keyBind: 'S' },
  { quadrant: 2, title: 'F2 4TH', subtitle: 'Cuarta Groove', keyBind: 'D' },
  { quadrant: 3, title: 'G2 5TH', subtitle: 'Quinta Punch', keyBind: 'F' },
];

const MELODY_PADS: ArQuadrantPad[] = [
  { quadrant: 0, title: 'Cm7', subtitle: 'Tónica', keyBind: 'A' },
  { quadrant: 1, title: 'Ab MAJ7', subtitle: 'Cálido', keyBind: 'S' },
  { quadrant: 2, title: 'Fm7', subtitle: 'Subdominante', keyBind: 'D' },
  { quadrant: 3, title: 'G7 ALT', subtitle: 'Resolución', keyBind: 'F' },
];

const FX_PADS: ArQuadrantPad[] = [
  { quadrant: 0, title: 'LOW-PASS', subtitle: 'Filtro Grave', keyBind: 'A' },
  { quadrant: 1, title: 'HIGH-PASS', subtitle: 'Filtro Agudo', keyBind: 'S' },
  { quadrant: 2, title: 'ECHO SYNC', subtitle: 'Delay al BPM', keyBind: 'D' },
  { quadrant: 3, title: 'REVERB', subtitle: 'Espacio DJ', keyBind: 'F' },
];

export function ArStageHud({
  activeDeck,
  onSelectDeck,
  cameraEnabled,
  onToggleCamera,
  bpm,
  onChangeBpm,
  isPlaying,
  isOverdubbing,
  currentStep,
  onToggleLoopCenter,
  onTogglePlay,
  onClearLoop,
  onCycleGroove,
  selectedKitId,
  onSelectKit,
  selectedBassId,
  onSelectBass,
  selectedInstrumentId,
  onSelectInstrument,
  pads,
  quadrantFlashes,
  onTriggerQuadrant,
  fx,
  onChangeFx,
  onGestureEvent,
  engineStatus,
  isRecordingSession,
  onToggleSessionRecord,
  onOpenDrawer,
  melodyLoopCount,
  melodyLoopEnabled,
  onToggleMelodyLoop,
}: ArStageHudProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const recognizerRef = useRef<GestureRecognizer>(new GestureRecognizer());
  const ripplesRef = useRef<PinchRipple[]>([]);
  const nextRippleIdRef = useRef(1);

  const activeDeckRef = useRef<DeckId>(activeDeck);
  const onGestureRef = useRef(onGestureEvent);
  const [handCursors, setHandCursors] = useState<HandCursorState[]>([]);
  const [cameraStatus, setCameraStatus] = useState<string>('Cámara lista');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const activeMeta = STUDIO_DECKS.find((d) => d.id === activeDeck) ?? STUDIO_DECKS[0];
  const accentColorRef = useRef(activeMeta.color);

  useEffect(() => {
    activeDeckRef.current = activeDeck;
    accentColorRef.current = activeMeta.color;
  }, [activeDeck, activeMeta.color]);

  useEffect(() => {
    onGestureRef.current = onGestureEvent;
  }, [onGestureEvent]);

  const spawnRipple = (x: number, y: number, color = accentColorRef.current) => {
    const now = performance.now();
    ripplesRef.current.push({
      id: nextRippleIdRef.current++,
      x,
      y,
      color,
      startedAt: now,
    });
    ripplesRef.current = ripplesRef.current.filter((r) => now - r.startedAt < 720);
  };

  // Full-screen AR camera + MediaPipe + ripple animation loop
  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let landmarker: Awaited<ReturnType<typeof getHandLandmarker>> | null = null;
    const recognizer = recognizerRef.current;
    recognizer.reset();

    const syncCanvasSize = () => {
      const c = canvasRef.current;
      const stage = stageRef.current;
      if (!c || !stage) return;
      const rect = stage.getBoundingClientRect();
      if (c.width !== Math.round(rect.width) || c.height !== Math.round(rect.height)) {
        c.width = Math.max(320, Math.round(rect.width));
        c.height = Math.max(240, Math.round(rect.height));
      }
    };

    const startLoop = async () => {
      setCameraError(null);
      if (cameraEnabled) {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError('Tu navegador no permite acceso a cámara en este contexto.');
        } else {
          setCameraStatus('Activando cámara...');
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
              audio: false,
            });
            if (cancelled) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            const video = videoRef.current;
            if (video) {
              video.srcObject = stream;
              await video.play();
            }
            setCameraStatus('Cargando MediaPipe Hands...');
            landmarker = await getHandLandmarker();
            if (!cancelled) {
              setCameraStatus('Tracking AR activo · Pellizca para disparar');
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Permiso de cámara denegado';
            setCameraError(`No se pudo activar la cámara: ${msg}`);
            setCameraStatus('Modo táctil / teclado');
          }
        }
      } else {
        setHandCursors([]);
        setCameraStatus('Activa la cámara para gestos AR');
      }

      const renderFrame = () => {
        if (cancelled) return;
        syncCanvasSize();
        const c = canvasRef.current;
        const v = videoRef.current;
        const now = performance.now();

        let detectedHands: ReturnType<typeof detectHandsOnVideo> = [];
        const pinchHands = new Set<number>();

        if (cameraEnabled && landmarker && v && v.readyState >= 2) {
          detectedHands = detectHandsOnVideo(landmarker, v, now);
          const { cursors, events } = recognizer.processHands(
            detectedHands,
            now,
            activeDeckRef.current,
            {
              enableSwipe: true,
              enableAirStrike: true,
              enableFingerModes: true,
              enableFxControl: true,
            }
          );

          cursors.forEach((cur) => {
            if (cur.isPinching) pinchHands.add(cur.handIndex);
          });
          setHandCursors(cursors);

          events.forEach((evt) => {
            if ((evt.type === 'pad-hit' || evt.type === 'loop-toggle') && evt.x !== undefined && evt.y !== undefined) {
              spawnRipple(evt.x, evt.y, evt.type === 'loop-toggle' ? '#ff4b4b' : accentColorRef.current);
            }
            onGestureRef.current(evt);
          });
        }

        if (c) {
          const ctx = c.getContext('2d');
          if (ctx) {
            drawArHandOverlay(
              ctx,
              detectedHands,
              c.width,
              c.height,
              pinchHands,
              ripplesRef.current,
              now,
              accentColorRef.current
            );
          }
        }

        rafId = window.requestAnimationFrame(renderFrame);
      };

      rafId = window.requestAnimationFrame(renderFrame);
    };

    void startLoop();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraEnabled]);

  // Determine the 4 quadrant pad descriptors for the active AR mode
  const beatQuadrants: ArQuadrantPad[] = [
    { quadrant: 0, title: 'KICK', subtitle: pads[0]?.sampleName ?? 'kick', keyBind: 'A' },
    { quadrant: 1, title: 'SNARE', subtitle: pads[1]?.sampleName ?? 'snare', keyBind: 'S' },
    { quadrant: 2, title: 'HI-HAT', subtitle: pads[3]?.sampleName ?? 'hihat', keyBind: 'D' },
    { quadrant: 3, title: 'CLAP', subtitle: pads[2]?.sampleName ?? 'clap', keyBind: 'F' },
  ];

  const activeQuadrants =
    activeDeck === 'beats'
      ? beatQuadrants
      : activeDeck === 'bass'
      ? BASS_PADS
      : activeDeck === 'melody'
      ? MELODY_PADS
      : FX_PADS;

  const hoveredQuadrants = new Set<number>();
  let centerLoopHovered = false;
  handCursors.forEach((cur) => {
    if (cur.hoveredPadIndex === -1) centerLoopHovered = true;
    else if (cur.hoveredPadIndex !== null) hoveredQuadrants.add(cur.hoveredPadIndex);
  });

  // Circular LOOP SVG progress ring math
  const loopProgress = isPlaying ? (currentStep + 1) / 16 : 0.62;
  const ringRadius = 78;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - loopProgress);

  const renderQuadrantIcon = (quadrant: 0 | 1 | 2 | 3) => {
    if (activeDeck === 'beats') {
      if (quadrant === 0) return <KickDrumIcon />;
      if (quadrant === 1) return <SnareDrumIcon />;
      if (quadrant === 2) return <HiHatIcon />;
      return <ClapIcon />;
    }
    if (activeDeck === 'bass') return <BassWaveIcon />;
    if (activeDeck === 'melody') return <MelodyChordIcon />;
    return <FxDialIcon />;
  };

  const handleQuadrantPointer = (
    quadrant: 0 | 1 | 2 | 3,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    const stage = stageRef.current;
    if (stage) {
      const rect = stage.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      spawnRipple(nx, ny, activeMeta.color);
      onTriggerQuadrant(quadrant, nx, ny);
    } else {
      onTriggerQuadrant(quadrant);
    }
  };

  const bassInstruments = REAL_MELODIC_INSTRUMENTS.filter(
    (i) => i.category === 'Bajos' || i.id === 'synth-bass'
  );

  return (
    <div
      ref={stageRef}
      className={`ar-stage mode-${activeDeck}`}
      style={{ '--mode-accent': activeMeta.color } as React.CSSProperties}
    >
      {/* Background: Full-Screen Mirrored Live Webcam OR Ambient Studio Backdrop */}
      <div className="ar-backdrop" aria-hidden="true" />
      <video
        ref={videoRef}
        className={`ar-camera-video ${cameraEnabled ? 'is-live' : ''}`}
        playsInline
        muted
      />

      {/* Full-Screen AR Canvas: Glowing Cyan Hand Skeletons + Expanding Pinch Ripples */}
      <canvas ref={canvasRef} className="ar-skeleton-canvas" aria-hidden="true" />

      {/* Top Floating AR HUD Controls */}
      <header className="ar-top-bar">
        <div className="ar-top-left">
          <div className="ar-glass-pill ar-brand-pill">
            <span className={`ar-live-dot ${engineStatus.drumKitReady ? 'is-ready' : ''}`} />
            <span className="ar-brand-name">AIRDECK</span>
          </div>

          {/* Active Real Sound Selector for Current Mode */}
          {activeDeck === 'beats' && (
            <select
              id="ar-kit-select"
              className="ar-glass-select"
              value={selectedKitId}
              onChange={(e) => onSelectKit(e.target.value)}
              aria-label="Kit de batería real"
            >
              {REAL_DRUM_KITS.map((kit) => (
                <option key={kit.id} value={kit.id}>
                  Kit: {kit.name}
                </option>
              ))}
            </select>
          )}

          {activeDeck === 'bass' && (
            <select
              id="ar-bass-select"
              className="ar-glass-select"
              value={selectedBassId}
              onChange={(e) => onSelectBass(e.target.value)}
              aria-label="Bajo muestreado real"
            >
              {bassInstruments.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
          )}

          {activeDeck === 'melody' && (
            <select
              id="ar-instrument-select"
              className="ar-glass-select"
              value={selectedInstrumentId}
              onChange={(e) => onSelectInstrument(e.target.value)}
              aria-label="Instrumento melódico real"
            >
              {REAL_MELODIC_INSTRUMENTS.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))}
            </select>
          )}

          <div className="ar-glass-pill ar-bpm-pill" aria-label="Control de BPM">
            <button
              type="button"
              className="ar-mini-btn"
              onClick={() => onChangeBpm(Math.max(60, bpm - 2))}
              aria-label="Bajar BPM"
            >
              −
            </button>
            <span className="ar-bpm-val">{bpm} BPM</span>
            <button
              type="button"
              className="ar-mini-btn"
              onClick={() => onChangeBpm(Math.min(180, bpm + 2))}
              aria-label="Subir BPM"
            >
              +
            </button>
          </div>
        </div>

        {/* Center AR Mode Headline (matches exact reference mockup) */}
        <div className="ar-center-headline" aria-live="polite">
          <FingerCountIcon count={activeMeta.fingers} size={26} />
          <h1>{activeMeta.uppercaseTitle}</h1>
        </div>

        {/* Right Floating Studio Tools */}
        <div className="ar-top-right">
          <button
            id="btn-open-mic-drawer"
            type="button"
            className="ar-glass-btn"
            onClick={() => onOpenDrawer('mic')}
            title="Grabar melodía o ritmo con micrófono y adaptarlo a cualquier instrumento real"
          >
            <Mic size={15} />
            <span>Mic → Inst</span>
          </button>

          <button
            id="btn-open-studio-drawer"
            type="button"
            className="ar-glass-btn"
            onClick={() => onOpenDrawer('studio')}
            title="Biblioteca SoundFont, Secuenciador 16 pasos y Custom Sampler .WAV/.MP3"
          >
            <Library size={15} />
            <span>Biblioteca</span>
          </button>

          <button
            id="btn-open-mixer-drawer"
            type="button"
            className="ar-glass-btn"
            onClick={() => onOpenDrawer('mixer')}
            title="Mezclador de canales y grabaciones WAV"
          >
            <SlidersHorizontal size={15} />
            <span>Mixer</span>
          </button>

          <button
            id="btn-ar-rec-wav"
            type="button"
            className={`ar-glass-btn ${isRecordingSession ? 'is-danger' : ''}`}
            onClick={onToggleSessionRecord}
            title="Grabar toda la mezcla en vivo en WAV 16-bit"
          >
            {isRecordingSession ? <Square size={13} fill="currentColor" /> : <Disc3 size={15} />}
            <span>{isRecordingSession ? 'Guardar WAV' : 'REC'}</span>
          </button>

          <button
            id="btn-ar-camera-toggle"
            type="button"
            className={`ar-glass-btn ${cameraEnabled ? 'is-live-cam' : 'is-cta-cam'}`}
            onClick={onToggleCamera}
          >
            {cameraEnabled ? <Camera size={15} /> : <CameraOff size={15} />}
            <span>{cameraEnabled ? 'Cámara ON' : 'Activar Cámara'}</span>
          </button>
        </div>
      </header>

      {/* Optional Camera Error / Status Banner */}
      {cameraError && (
        <div className="ar-floating-alert" role="alert">
          {cameraError}
        </div>
      )}

      {/* Center 4-Quadrant Glass AR Grid + Central Circular LOOP Ring */}
      <main className="ar-grid-wrapper">
        <div className="ar-quadrants-grid">
          {activeQuadrants.map((pad) => {
            const isTriggered = Boolean(quadrantFlashes[pad.quadrant]);
            const isHovered = hoveredQuadrants.has(pad.quadrant);
            const cornerClass =
              pad.quadrant === 0
                ? 'q-tl'
                : pad.quadrant === 1
                ? 'q-tr'
                : pad.quadrant === 2
                ? 'q-bl'
                : 'q-br';

            return (
              <button
                key={`${activeDeck}-${pad.quadrant}`}
                id={`ar-pad-${pad.quadrant}`}
                type="button"
                className={`ar-quadrant ${cornerClass} ${isTriggered ? 'is-triggered' : ''} ${
                  isHovered ? 'is-hovered' : ''
                }`}
                onPointerDown={(e) => handleQuadrantPointer(pad.quadrant, e)}
              >
                <div className="ar-quadrant-corner-content">
                  <div className="ar-quadrant-icon">{renderQuadrantIcon(pad.quadrant)}</div>
                  <div className="ar-quadrant-title">{pad.title}</div>
                  <div className="ar-quadrant-sub">
                    {pad.subtitle} · [{pad.keyBind}]
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Center Circular Frosted-Glass LOOP Ring */}
        <div className="ar-loop-hub-wrap">
          <button
            id="btn-ar-loop-center"
            type="button"
            className={`ar-loop-hub ${isPlaying ? 'is-playing' : ''} ${
              isOverdubbing ? 'is-recording' : ''
            } ${centerLoopHovered ? 'is-hovered' : ''}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              spawnRipple(0.5, 0.5, '#ff4b4b');
              onToggleLoopCenter();
            }}
            title="Toca o haz pinch en el centro para grabar/reproducir el Loop"
          >
            <svg className="ar-loop-svg" viewBox="0 0 184 184" aria-hidden="true">
              <circle
                cx="92"
                cy="92"
                r={ringRadius}
                className="ar-loop-track"
              />
              <circle
                cx="92"
                cy="92"
                r={ringRadius}
                className={`ar-loop-progress ${isOverdubbing ? 'is-rec-arc' : ''}`}
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div className="ar-loop-inner">
              <span className="ar-loop-label">LOOP</span>
              <span className="ar-loop-state">
                {isOverdubbing
                  ? '● REC OVERDUB'
                  : isPlaying
                  ? `STEP ${String(currentStep + 1).padStart(2, '0')}/16`
                  : 'TAP / PINCH'}
              </span>
            </div>
          </button>

          {/* Compact Floating Loop Mini Controls right below the central ring */}
          <div className="ar-loop-micro-bar">
            <button
              id="btn-ar-play-toggle"
              type="button"
              className="ar-micro-chip"
              onClick={onTogglePlay}
              title="Play / Stop (Espacio)"
            >
              {isPlaying ? <Pause size={12} /> : <Play size={12} />}
              {isPlaying ? 'Stop' : 'Play'}
            </button>
            <button
              id="btn-ar-groove-cycle"
              type="button"
              className="ar-micro-chip"
              onClick={onCycleGroove}
              title="Cargar siguiente ritmo DJ precargado"
            >
              <Sparkles size={12} />
              Groove
            </button>
            <button
              id="btn-ar-clear-loop"
              type="button"
              className="ar-micro-chip"
              onClick={onClearLoop}
              title="Limpiar el loop actual"
            >
              <Eraser size={12} />
              Limpiar
            </button>
          </div>
        </div>

        {/* Contextual Floating Action Chip in Melody or FX mode */}
        {activeDeck === 'melody' && (
          <div className="ar-context-strip">
            <button
              type="button"
              className="ar-glass-btn is-melody-cta"
              onClick={() => onOpenDrawer('mic')}
            >
              <Mic size={14} />
              Tararear Melodía → Instrumento Real
            </button>
            {melodyLoopCount > 0 && (
              <button
                type="button"
                className={`ar-glass-btn ${melodyLoopEnabled ? 'is-live-cam' : ''}`}
                onClick={onToggleMelodyLoop}
              >
                Loop Melodía ({melodyLoopCount} notas): {melodyLoopEnabled ? 'ON' : 'OFF'}
              </button>
            )}
          </div>
        )}

        {activeDeck === 'fx' && (
          <div className="ar-context-strip">
            <div className="ar-glass-pill">
              Filtro:{' '}
              <strong>
                {Math.abs(fx.filterPosition) < 0.06
                  ? 'NEUTRAL'
                  : fx.filterPosition < 0
                  ? `LPF ${Math.round(140 * Math.pow(18000 / 140, 1 + fx.filterPosition))}Hz`
                  : `HPF ${Math.round(60 * Math.pow(5200 / 60, fx.filterPosition))}Hz`}
              </strong>
            </div>
            <div className="ar-glass-pill">
              Reverb: <strong>{Math.round(fx.reverbMix * 100)}%</strong> · Delay:{' '}
              <strong>{Math.round(fx.delayMix * 100)}%</strong>
            </div>
            <button
              type="button"
              className="ar-glass-btn"
              onClick={() =>
                onChangeFx({ filterPosition: 0, delayMix: 0.14, reverbMix: 0.2 })
              }
            >
              Reset FX
            </button>
          </div>
        )}
      </main>

      {/* Bottom Floating 4-Mode Finger Pills (exact match to reference image) */}
      <footer className="ar-bottom-dock">
        <div className="ar-mode-pills" role="tablist" aria-label="Modos de producción AR">
          {STUDIO_DECKS.map((deck) => {
            const isActive = deck.id === activeDeck;
            return (
              <button
                key={deck.id}
                id={`pill-mode-${deck.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`ar-mode-pill pill-${deck.id} ${isActive ? 'is-active' : ''}`}
                onClick={() => onSelectDeck(deck.id)}
              >
                <FingerCountIcon count={deck.fingers} size={18} />
                <span>{deck.title}</span>
              </button>
            );
          })}
        </div>
        <div className="ar-gesture-hint">{cameraStatus}</div>
      </footer>
    </div>
  );
}
