import { useEffect, useRef } from 'react';
import {
  Camera,
  CameraOff,
  Circle,
  Disc3,
  Pause,
  Play,
  Radio,
  Square,
} from 'lucide-react';
import type { EngineLoadStatus } from '../types/studio';
import { audioEngine } from '../audio/audioEngine';

interface TopTransportBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  bpm: number;
  onChangeBpm: (next: number) => void;
  onTapTempo: () => void;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
  isOverdubbing: boolean;
  onToggleOverdub: () => void;
  isRecordingSession: boolean;
  onToggleSessionRecord: () => void;
  cameraEnabled: boolean;
  onToggleCamera: () => void;
  engineStatus: EngineLoadStatus;
}

export function TopTransportBar({
  isPlaying,
  onTogglePlay,
  bpm,
  onChangeBpm,
  onTapTempo,
  metronomeOn,
  onToggleMetronome,
  isOverdubbing,
  onToggleOverdub,
  isRecordingSession,
  onToggleSessionRecord,
  cameraEnabled,
  onToggleCamera,
  engineStatus,
}: TopTransportBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const analyser = audioEngine.getAnalyser();
          const barCount = 24;
          const gap = 2;
          const barW = (w - gap * (barCount - 1)) / barCount;

          if (analyser) {
            const bins = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteFrequencyData(bins);
            for (let i = 0; i < barCount; i++) {
              const binIdx = Math.min(bins.length - 1, Math.floor((i / barCount) * bins.length * 0.7));
              const norm = bins[binIdx] / 255;
              const barH = Math.max(3, norm * (h - 6));
              const x = i * (barW + gap);
              ctx.fillStyle = norm > 0.72 ? '#e5484d' : norm > 0.42 ? '#f07427' : '#25c47f';
              ctx.fillRect(x, h - barH - 2, barW, barH);
            }
          } else {
            for (let i = 0; i < barCount; i++) {
              const x = i * (barW + gap);
              ctx.fillStyle = 'rgba(155, 163, 174, 0.28)';
              ctx.fillRect(x, h - 5, barW, 3);
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const isLoading = !engineStatus.drumKitReady || !engineStatus.instrumentReady;

  return (
    <header className="transport-bar">
      <div className="brand-block">
        <span className="brand-led" aria-hidden="true" />
        <div>
          <h1 className="brand-title">AirDeck Studio</h1>
          <span className="brand-subtitle">REAL SAMPLES · GESTURE DJ · MIC-TO-INSTRUMENT</span>
        </div>
      </div>

      <div className="transport-controls" role="group" aria-label="Transporte principal">
        <button
          id="btn-transport-play"
          type="button"
          className={`hw-btn ${isPlaying ? 'is-active-emerald' : ''}`}
          onClick={onTogglePlay}
          title="Reproducir / Detener (Espacio)"
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
          {isPlaying ? 'STOP' : 'PLAY'}
        </button>

        <div className="bpm-lcd" aria-label="Tempo BPM">
          <button
            id="btn-bpm-down"
            type="button"
            className="bpm-step-btn"
            onClick={() => onChangeBpm(Math.max(60, bpm - 1))}
            aria-label="Bajar BPM"
          >
            -
          </button>
          <div className="bpm-readout">
            {bpm}
            <span>BPM</span>
          </div>
          <button
            id="btn-bpm-up"
            type="button"
            className="bpm-step-btn"
            onClick={() => onChangeBpm(Math.min(180, bpm + 1))}
            aria-label="Subir BPM"
          >
            +
          </button>
        </div>

        <button
          id="btn-tap-tempo"
          type="button"
          className="hw-btn"
          onClick={onTapTempo}
          title="Pulsa al ritmo para calcular el BPM"
        >
          TAP
        </button>

        <button
          id="btn-metronome"
          type="button"
          className={`hw-btn ${metronomeOn ? 'is-active-amber' : ''}`}
          onClick={onToggleMetronome}
          title="Activar metrónomo con percusión real"
        >
          <Radio size={14} />
          CLICK
        </button>

        <button
          id="btn-loop-overdub"
          type="button"
          className={`hw-btn ${isOverdubbing ? 'is-active-crimson' : ''}`}
          onClick={onToggleOverdub}
          title="Grabar golpes de pad en vivo sobre el secuenciador (R)"
        >
          <Circle size={13} fill={isOverdubbing ? 'currentColor' : 'none'} />
          OVERDUB
        </button>

        <button
          id="btn-session-rec"
          type="button"
          className={`hw-btn ${isRecordingSession ? 'is-active-crimson' : ''}`}
          onClick={onToggleSessionRecord}
          title="Grabar la mezcla completa en WAV 16-bit"
        >
          {isRecordingSession ? <Square size={13} /> : <Disc3 size={14} />}
          {isRecordingSession ? 'GUARDAR WAV' : 'REC MIX'}
        </button>
      </div>

      <div className="transport-right">
        <div className="spectrum-display" aria-label="Analizador de espectro maestro">
          <canvas ref={canvasRef} width={152} height={36} />
        </div>

        <div className="engine-status-readout" title={engineStatus.error ?? 'Biblioteca de samples reales'}>
          <span
            className={`status-dot ${
              engineStatus.error ? 'error' : isLoading ? 'loading' : ''
            }`}
          />
          {engineStatus.error
            ? 'ERROR AUDIO'
            : isLoading
            ? `SAMPLES ${Math.min(engineStatus.drumKitProgress, engineStatus.instrumentProgress)}%`
            : `${engineStatus.drumKitId} READY`}
        </div>

        <button
          id="btn-camera-toggle"
          type="button"
          className={`hw-btn ${cameraEnabled ? 'is-active-emerald' : ''}`}
          onClick={onToggleCamera}
        >
          {cameraEnabled ? <Camera size={15} /> : <CameraOff size={15} />}
          {cameraEnabled ? 'CÁMARA ON' : 'GESTOS CÁMARA'}
        </button>
      </div>
    </header>
  );
}
