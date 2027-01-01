import { useEffect, useRef, useState } from 'react';
import { Hand, Maximize2, Minimize2, X } from 'lucide-react';
import type { DeckId, GestureEvent, HandCursorState } from '../types/studio';
import { GestureRecognizer } from '../vision/gestureRecognizer';
import {
  detectHandsOnVideo,
  drawHandSkeleton,
  getHandLandmarker,
} from '../vision/handTracker';

interface CameraHudProps {
  enabled: boolean;
  activeDeck: DeckId;
  onClose: () => void;
  onCursorsUpdate: (cursors: HandCursorState[]) => void;
  onGestureEvent: (event: GestureEvent) => void;
}

export function CameraHud({
  enabled,
  activeDeck,
  onClose,
  onCursorsUpdate,
  onGestureEvent,
}: CameraHudProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recognizerRef = useRef<GestureRecognizer>(new GestureRecognizer());
  const activeDeckRef = useRef<DeckId>(activeDeck);
  const onCursorsRef = useRef(onCursorsUpdate);
  const onGestureRef = useRef(onGestureEvent);

  const [minimized, setMinimized] = useState(false);
  const [statusText, setStatusText] = useState('Iniciando cámara y MediaPipe...');
  const [lastGestureLabel, setLastGestureLabel] = useState('Esperando manos...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [enableSwipe, setEnableSwipe] = useState(true);
  const [enableAirStrike, setEnableAirStrike] = useState(true);

  const swipeRef = useRef(enableSwipe);
  const airStrikeRef = useRef(enableAirStrike);

  useEffect(() => {
    activeDeckRef.current = activeDeck;
  }, [activeDeck]);

  useEffect(() => {
    onCursorsRef.current = onCursorsUpdate;
    onGestureRef.current = onGestureEvent;
  }, [onCursorsUpdate, onGestureEvent]);

  useEffect(() => {
    swipeRef.current = enableSwipe;
    airStrikeRef.current = enableAirStrike;
  }, [enableSwipe, enableAirStrike]);

  useEffect(() => {
    if (!enabled) {
      onCursorsRef.current([]);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    const recognizer = recognizerRef.current;
    recognizer.reset();

    const startVision = async () => {
      setErrorMsg(null);
      setStatusText('Solicitando cámara...');

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Tu navegador no permite acceso a cámara en este contexto.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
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

        setStatusText('Cargando modelo de manos...');
        const landmarker = await getHandLandmarker();
        if (cancelled) return;

        setStatusText('Tracking activo · 2 manos');

        const loop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;

          if (v && c && v.readyState >= 2) {
            if (c.width !== v.videoWidth || c.height !== v.videoHeight) {
              c.width = v.videoWidth || 640;
              c.height = v.videoHeight || 480;
            }
            const now = performance.now();
            const detected = detectHandsOnVideo(landmarker, v, now);
            const { cursors, events } = recognizer.processHands(
              detected,
              now,
              activeDeckRef.current,
              {
                enableSwipe: swipeRef.current,
                enableAirStrike: airStrikeRef.current,
                enableFxControl: true,
              }
            );

            const pinchSet = new Set<number>();
            cursors.forEach((cur) => {
              if (cur.isPinching) pinchSet.add(cur.handIndex);
            });

            const ctx = c.getContext('2d');
            if (ctx) {
              drawHandSkeleton(ctx, detected, c.width, c.height, pinchSet);
            }

            onCursorsRef.current(cursors);

            if (events.length > 0) {
              events.forEach((evt) => {
                onGestureRef.current(evt);
                if (evt.type === 'swipe-left') setLastGestureLabel('SWIPE ← SIGUIENTE DECK');
                else if (evt.type === 'swipe-right') setLastGestureLabel('SWIPE → DECK ANTERIOR');
                else if (evt.type === 'pad-hit') setLastGestureLabel(`PAD #${(evt.padIndex ?? 0) + 1} HIT`);
                else if (evt.type === 'fx-update') setLastGestureLabel('MODULANDO DJ FX');
              });
            } else if (cursors.length === 0) {
              setLastGestureLabel('Muestra tus manos a la cámara');
            } else if (cursors[0].isOpenPalm) {
              setLastGestureLabel('PALMA ABIERTA · LISTO PARA SWIPE / FX');
            } else if (cursors[0].isPinching) {
              setLastGestureLabel('PINCH ACTIVO');
            }
          }

          rafId = window.requestAnimationFrame(loop);
        };

        rafId = window.requestAnimationFrame(loop);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo iniciar la cámara';
        setErrorMsg(`Cámara no disponible: ${msg}`);
        setStatusText('Modo sin cámara');
      }
    };

    void startVision();

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
      onCursorsRef.current([]);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <aside className={`camera-hud ${minimized ? 'is-minimized' : ''}`} aria-label="Panel de cámara y gestos">
      <div className="camera-hud-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Hand size={13} color="#25c47f" />
          VISION HUD
        </span>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            className="bpm-step-btn"
            onClick={() => setMinimized((m) => !m)}
            aria-label={minimized ? 'Expandir cámara' : 'Minimizar cámara'}
          >
            {minimized ? <Maximize2 size={11} /> : <Minimize2 size={11} />}
          </button>
          <button
            type="button"
            className="bpm-step-btn"
            onClick={onClose}
            aria-label="Desactivar cámara"
          >
            <X size={12} />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="camera-stage">
          <video ref={videoRef} className="camera-video" playsInline muted />
          <canvas ref={canvasRef} className="camera-overlay-canvas" />
          {(activeDeck === 'beats' || activeDeck === 'library') && (
            <div className="camera-pad-guides" aria-hidden="true">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="camera-pad-guide-cell">
                  P{i + 1}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="camera-hud-footer">
        {errorMsg ? (
          <div className="error-banner">{errorMsg}</div>
        ) : (
          <>
            <div className="gesture-badge">{lastGestureLabel}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.67rem' }}>
              <span>{statusText}</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`hw-btn compact ${enableSwipe ? 'is-active-emerald' : ''}`}
                onClick={() => setEnableSwipe((v) => !v)}
              >
                Swipe {enableSwipe ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className={`hw-btn compact ${enableAirStrike ? 'is-active-amber' : ''}`}
                onClick={() => setEnableAirStrike((v) => !v)}
              >
                Air-Hit {enableAirStrike ? 'ON' : 'OFF'}
              </button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
