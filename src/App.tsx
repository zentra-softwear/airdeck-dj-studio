import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type {
  CustomSamplePad,
  DeckId,
  DjFxState,
  DrumPadConfig,
  EngineLoadStatus,
  GestureEvent,
  MusicalNoteEvent,
  RecordedClip,
  TrackMixerState,
} from './types/studio';
import { STUDIO_DECKS } from './types/decks';
import {
  DEFAULT_DRUM_PADS,
  REAL_MELODIC_INSTRUMENTS,
} from './audio/soundCatalog';
import {
  createEmptyPattern,
  DEMO_MELODY_PRESETS,
  GROOVE_PRESETS,
} from './audio/presets';
import { audioEngine } from './audio/audioEngine';
import { computeWaveformPeaks } from './audio/wavEncoder';
import { ArStageHud } from './components/ArStageHud';
import { BeatDeck } from './components/BeatDeck';
import { MixerLooperDeck } from './components/MixerLooperDeck';
import { MicToInstrumentDeck } from './components/MicToInstrumentDeck';
import { SoundLibraryDeck } from './components/SoundLibraryDeck';

const INITIAL_FX: DjFxState = {
  filterPosition: 0,
  filterResonance: 2.4,
  delayMix: 0.14,
  delayFeedback: 0.34,
  delayDivision: '1/8',
  reverbMix: 0.2,
  masterVolume: 0.94,
};

const INITIAL_MIXER: TrackMixerState = {
  drumsVolume: 0.96,
  drumsMuted: false,
  melodyVolume: 0.88,
  melodyMuted: false,
  samplerVolume: 0.92,
  samplerMuted: false,
};

// Maps the 4 AR Beats quadrants (TL=Kick, TR=Snare, BL=Hi-Hat, BR=Clap) to canonical 8-pad indices
const AR_BEAT_PAD_MAP: Record<0 | 1 | 2 | 3, number> = {
  0: 0, // Kick
  1: 1, // Snare
  2: 3, // Closed Hi-Hat
  3: 2, // Clap
};

// Real Bass notes (C minor groove: C2, D#2, F2, G2)
const AR_BASS_NOTES: Record<0 | 1 | 2 | 3, number> = {
  0: 36,
  1: 39,
  2: 41,
  3: 43,
};

// Expressive Melodic chord voicings (Cm7, Abmaj7, Fm7, G7)
const AR_MELODY_CHORDS: Record<0 | 1 | 2 | 3, number[]> = {
  0: [60, 63, 67, 70],
  1: [56, 60, 63, 67],
  2: [53, 56, 60, 63],
  3: [55, 59, 62, 65],
};

const QUADRANT_KEY_MAP: Record<string, 0 | 1 | 2 | 3> = {
  a: 0,
  s: 1,
  d: 2,
  f: 3,
  q: 0,
  w: 1,
};

function createInitialCustomPads(): CustomSamplePad[] {
  return Array.from({ length: 8 }, (_, id) => ({
    id,
    name: `Slot Vacío #${id + 1}`,
    source: 'empty',
    durationSec: 0,
    gain: 1.0,
    playbackRate: 1.0,
    waveformPeaks: [],
    audioBuffer: null,
  }));
}

function createEmptyBassSteps(): Array<number | null> {
  return Array.from({ length: 16 }, () => null);
}

export default function App() {
  const [activeDeck, setActiveDeck] = useState<DeckId>('beats');
  const [openDrawer, setOpenDrawer] = useState<'mic' | 'studio' | 'mixer' | null>(null);
  const [studioTab, setStudioTab] = useState<'library' | 'sequencer'>('library');
  const [toastText, setToastText] = useState<string | null>(null);

  // Audio & Real Instruments
  const [selectedKitId, setSelectedKitId] = useState('TR-808');
  const [selectedBassId, setSelectedBassId] = useState('slap-bass');
  const [selectedInstrumentId, setSelectedInstrumentId] = useState('grand-piano');
  const [pads, setPads] = useState<DrumPadConfig[]>(DEFAULT_DRUM_PADS);
  const [engineStatus, setEngineStatus] = useState<EngineLoadStatus>(audioEngine.getStatus());

  // Central Circular LOOP Engine (Drums + Bass + Melody synced)
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(GROOVE_PRESETS[0].bpm);
  const [isOverdubbing, setIsOverdubbing] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [presetCycleIdx, setPresetCycleIdx] = useState(0);
  const [pattern, setPattern] = useState<boolean[][]>(() =>
    GROOVE_PRESETS[0].steps.map((row) => [...row])
  );
  const [bassSteps, setBassSteps] = useState<Array<number | null>>(createEmptyBassSteps);
  const [quadrantFlashes, setQuadrantFlashes] = useState<Record<number, boolean>>({});
  const [activePadFlashes, setActivePadFlashes] = useState<Record<number, boolean>>({});

  // DJ FX, Mixer & Session WAV Recorder
  const [fx, setFx] = useState<DjFxState>(INITIAL_FX);
  const [mixer, setMixer] = useState<TrackMixerState>(INITIAL_MIXER);
  const [isRecordingSession, setIsRecordingSession] = useState(false);
  const [recordings, setRecordings] = useState<RecordedClip[]>([]);

  // Mic-to-Instrument & Melodic Loop
  const [transcribedNotes, setTranscribedNotes] = useState<MusicalNoteEvent[]>(
    DEMO_MELODY_PRESETS[0].notes
  );
  const [melodyLoopNotes, setMelodyLoopNotes] = useState<MusicalNoteEvent[]>(
    DEMO_MELODY_PRESETS[0].notes
  );
  const [melodyLoopInstrumentId, setMelodyLoopInstrumentId] = useState('tenor-sax');
  const [melodyLoopEnabled, setMelodyLoopEnabled] = useState(false);

  // Custom Sampler Pads
  const [customPads, setCustomPads] = useState<CustomSamplePad[]>(createInitialCustomPads);

  // Camera AR Toggle
  const [cameraEnabled, setCameraEnabled] = useState(false);

  // Low-latency refs
  const patternRef = useRef(pattern);
  const bassStepsRef = useRef(bassSteps);
  const currentStepRef = useRef(currentStep);
  const isPlayingRef = useRef(isPlaying);
  const isOverdubbingRef = useRef(isOverdubbing);
  const melodyLoopEnabledRef = useRef(melodyLoopEnabled);
  const melodyLoopNotesRef = useRef(melodyLoopNotes);
  const melodyLoopInstrumentIdRef = useRef(melodyLoopInstrumentId);
  const customPadsRef = useRef(customPads);
  const activeDeckRef = useRef<DeckId>(activeDeck);
  const audioBootedRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    patternRef.current = pattern;
  }, [pattern]);

  useEffect(() => {
    bassStepsRef.current = bassSteps;
  }, [bassSteps]);

  useEffect(() => {
    currentStepRef.current = currentStep;
  }, [currentStep]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    isOverdubbingRef.current = isOverdubbing;
  }, [isOverdubbing]);

  useEffect(() => {
    melodyLoopEnabledRef.current = melodyLoopEnabled;
    melodyLoopNotesRef.current = melodyLoopNotes;
    melodyLoopInstrumentIdRef.current = melodyLoopInstrumentId;
  }, [melodyLoopEnabled, melodyLoopNotes, melodyLoopInstrumentId]);

  useEffect(() => {
    customPadsRef.current = customPads;
  }, [customPads]);

  useEffect(() => {
    activeDeckRef.current = activeDeck;
  }, [activeDeck]);

  useEffect(() => {
    const unsubStatus = audioEngine.subscribeStatus(setEngineStatus);
    const unsubPads = audioEngine.subscribePads(setPads);
    return () => {
      unsubStatus();
      unsubPads();
    };
  }, []);

  const ensureAudioReady = useCallback(() => {
    audioEngine.getAudioContext();
    if (!audioBootedRef.current) {
      audioBootedRef.current = true;
      void audioEngine.initializeDefaults();
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 1700);
  }, []);

  const flashQuadrant = useCallback((quadrant: number) => {
    setQuadrantFlashes((prev) => ({ ...prev, [quadrant]: true }));
    window.setTimeout(() => {
      setQuadrantFlashes((prev) => ({ ...prev, [quadrant]: false }));
    }, 180);
  }, []);

  const flashPad = useCallback((padIndex: number) => {
    setActivePadFlashes((prev) => ({ ...prev, [padIndex]: true }));
    window.setTimeout(() => {
      setActivePadFlashes((prev) => ({ ...prev, [padIndex]: false }));
    }, 140);
  }, []);

  const handleChangeFx = useCallback(
    (patch: Partial<DjFxState>) => {
      ensureAudioReady();
      setFx((prev) => {
        const next = { ...prev, ...patch };
        audioEngine.applyFxState(next, bpm);
        return next;
      });
    },
    [bpm, ensureAudioReady]
  );

  const handleResetFx = useCallback(() => {
    ensureAudioReady();
    setFx(INITIAL_FX);
    audioEngine.applyFxState(INITIAL_FX, bpm);
  }, [bpm, ensureAudioReady]);

  const handleChangeMixer = useCallback(
    (patch: Partial<TrackMixerState>) => {
      ensureAudioReady();
      setMixer((prev) => {
        const next = { ...prev, ...patch };
        audioEngine.applyMixerState(next);
        return next;
      });
    },
    [ensureAudioReady]
  );

  useEffect(() => {
    audioEngine.applyFxState(fx, bpm);
  }, [bpm, fx]);

  const handleTriggerDrumPad = useCallback(
    (padIndex: number, velocity = 0.94) => {
      ensureAudioReady();
      audioEngine.triggerDrumPad(padIndex, velocity);
      flashPad(padIndex);

      if (isPlayingRef.current && isOverdubbingRef.current) {
        const step = currentStepRef.current;
        setPattern((prev) =>
          prev.map((row, rIdx) =>
            rIdx === padIndex
              ? row.map((cell, sIdx) => (sIdx === step ? true : cell))
              : row
          )
        );
      }
    },
    [ensureAudioReady, flashPad]
  );

  const handleTriggerQuadrant = useCallback(
    (quadrant: 0 | 1 | 2 | 3) => {
      ensureAudioReady();
      flashQuadrant(quadrant);
      const mode = activeDeckRef.current;

      if (mode === 'beats') {
        const padIdx = AR_BEAT_PAD_MAP[quadrant];
        handleTriggerDrumPad(padIdx, 0.95);
      } else if (mode === 'bass') {
        const midi = AR_BASS_NOTES[quadrant];
        audioEngine.playBassNote(midi, { velocity: 112, durationSec: 0.45 });
        if (isPlayingRef.current && isOverdubbingRef.current) {
          const step = currentStepRef.current;
          setBassSteps((prev) => prev.map((v, idx) => (idx === step ? midi : v)));
        }
      } else if (mode === 'melody') {
        const chord = AR_MELODY_CHORDS[quadrant];
        chord.forEach((midi, i) => {
          audioEngine.playMelodicNote(midi, {
            velocity: 92 - i * 4,
            durationSec: 0.72,
          });
        });
      } else if (mode === 'fx') {
        if (quadrant === 0) {
          handleChangeFx({ filterPosition: -0.62, filterResonance: 4.5 });
          showToast('FX: LOW-PASS FILTER');
        } else if (quadrant === 1) {
          handleChangeFx({ filterPosition: 0.58, filterResonance: 4.2 });
          showToast('FX: HIGH-PASS FILTER');
        } else if (quadrant === 2) {
          handleChangeFx({ delayMix: 0.48, delayFeedback: 0.52 });
          showToast('FX: ECHO SYNC ACTIVO');
        } else {
          handleChangeFx({ reverbMix: 0.62 });
          showToast('FX: STUDIO REVERB');
        }
      }
    },
    [ensureAudioReady, flashQuadrant, handleChangeFx, handleTriggerDrumPad, showToast]
  );

  const handleToggleLoopCenter = useCallback(() => {
    ensureAudioReady();
    if (!isPlayingRef.current) {
      setIsPlaying(true);
      setIsOverdubbing(true);
      showToast('LOOP REC ACTIVO — PELLIZCA PADS PARA GRABAR');
    } else if (isOverdubbingRef.current) {
      setIsOverdubbing(false);
      showToast('LOOP EN REPRODUCCIÓN');
    } else {
      setIsOverdubbing(true);
      showToast('OVERDUB ACTIVADO');
    }
  }, [ensureAudioReady, showToast]);

  // 16-Step Synced Loop Clock (Drums + Bass + Transcribed Melody)
  useEffect(() => {
    if (!isPlaying) return;
    ensureAudioReady();

    let step = currentStepRef.current;
    const stepMs = (60 / bpm / 4) * 1000;

    const tick = () => {
      const currentPattern = patternRef.current;
      for (let row = 0; row < currentPattern.length; row++) {
        if (currentPattern[row]?.[step]) {
          audioEngine.triggerDrumPad(row, row === 0 ? 0.98 : 0.86);
          flashPad(row);
          if (activeDeckRef.current === 'beats') {
            if (row === 0) flashQuadrant(0);
            else if (row === 1) flashQuadrant(1);
            else if (row === 3) flashQuadrant(2);
            else if (row === 2) flashQuadrant(3);
          }
        }
      }

      const bassMidi = bassStepsRef.current[step];
      if (bassMidi !== null) {
        audioEngine.playBassNote(bassMidi, { velocity: 106, durationSec: 0.38 });
      }

      if (step === 0 && melodyLoopEnabledRef.current && melodyLoopNotesRef.current.length > 0) {
        const barDurationSec = (60 / bpm) * 4;
        const rawEnd = melodyLoopNotesRef.current.reduce(
          (m, n) => Math.max(m, n.startSec + n.durationSec),
          barDurationSec
        );
        const scale = rawEnd > barDurationSec ? barDurationSec / rawEnd : 1;
        void audioEngine.playMelodySequence(melodyLoopNotesRef.current, {
          instrumentId: melodyLoopInstrumentIdRef.current,
          tempoScale: scale,
        });
      }

      setCurrentStep(step);
      step = (step + 1) % 16;
    };

    tick();
    const timer = window.setInterval(tick, stepMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, bpm, ensureAudioReady, flashPad, flashQuadrant]);

  const switchDeckByDelta = useCallback(
    (delta: number) => {
      setActiveDeck((prev) => {
        const idx = STUDIO_DECKS.findIndex((d) => d.id === prev);
        const nextIdx = Math.max(0, Math.min(STUDIO_DECKS.length - 1, idx + delta));
        const nextDeck = STUDIO_DECKS[nextIdx];
        if (nextDeck.id !== prev) {
          showToast(`SWIPE → ${nextDeck.uppercaseTitle}`);
        }
        return nextDeck.id;
      });
    },
    [showToast]
  );

  // Route AR Hand Gestures (Pinch Hit, Center LOOP, Finger-Count Mode, Open-Palm Swipe, FX Sweep)
  const handleGestureEvent = useCallback(
    (event: GestureEvent) => {
      if (event.type === 'swipe-left') {
        switchDeckByDelta(1);
      } else if (event.type === 'swipe-right') {
        switchDeckByDelta(-1);
      } else if (event.type === 'mode-select' && event.mode) {
        setActiveDeck(event.mode);
        const meta = STUDIO_DECKS.find((d) => d.id === event.mode);
        if (meta) showToast(`MODO ${meta.uppercaseTitle}`);
      } else if (event.type === 'loop-toggle') {
        handleToggleLoopCenter();
      } else if (
        event.type === 'pad-hit' &&
        event.padIndex !== undefined &&
        event.padIndex >= 0 &&
        event.padIndex <= 3
      ) {
        handleTriggerQuadrant(event.padIndex as 0 | 1 | 2 | 3);
      } else if (event.type === 'fx-update' && event.fxX !== undefined && event.fxY !== undefined) {
        handleChangeFx({
          filterPosition: Number((event.fxX * 2 - 1).toFixed(2)),
          delayMix: Number((event.fxY * 0.52).toFixed(2)),
          reverbMix: Number((event.fxY * 0.64).toFixed(2)),
        });
      }
    },
    [
      handleChangeFx,
      handleToggleLoopCenter,
      handleTriggerQuadrant,
      showToast,
      switchDeckByDelta,
    ]
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;

      if (e.key === 'Escape' && openDrawer) {
        setOpenDrawer(null);
        return;
      }
      if (openDrawer) return;

      if (e.code === 'Space') {
        e.preventDefault();
        ensureAudioReady();
        setIsPlaying((p) => !p);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        switchDeckByDelta(1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        switchDeckByDelta(-1);
        return;
      }
      if (e.key === '1') setActiveDeck('beats');
      else if (e.key === '2') setActiveDeck('bass');
      else if (e.key === '3') setActiveDeck('melody');
      else if (e.key === '4') setActiveDeck('fx');
      else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        handleToggleLoopCenter();
      } else {
        const quad = QUADRANT_KEY_MAP[e.key.toLowerCase()];
        if (quad !== undefined && !e.repeat) {
          handleTriggerQuadrant(quad);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ensureAudioReady, handleToggleLoopCenter, handleTriggerQuadrant, openDrawer, switchDeckByDelta]);

  const handleSelectKit = (kitId: string) => {
    ensureAudioReady();
    setSelectedKitId(kitId);
    void audioEngine.loadDrumKit(kitId);
  };

  const handleSelectBass = (bassId: string) => {
    ensureAudioReady();
    setSelectedBassId(bassId);
    void audioEngine.loadBassInstrument(bassId);
  };

  const handleSelectInstrument = (instrumentId: string) => {
    ensureAudioReady();
    setSelectedInstrumentId(instrumentId);
    void audioEngine.loadMelodicInstrument(instrumentId);
  };

  const handleLoadPreset = (presetId: string) => {
    ensureAudioReady();
    const preset = GROOVE_PRESETS.find((g) => g.id === presetId);
    if (!preset) return;
    setPattern(preset.steps.map((row) => [...row]));
    setBpm(preset.bpm);
    if (preset.recommendedKitId !== selectedKitId) {
      handleSelectKit(preset.recommendedKitId);
    }
    showToast(`GROOVE: ${preset.name} (${preset.bpm} BPM)`);
  };

  const handleCycleGroove = () => {
    const playablePresets = GROOVE_PRESETS.filter((g) => g.id !== 'empty');
    const nextIdx = (presetCycleIdx + 1) % playablePresets.length;
    setPresetCycleIdx(nextIdx);
    handleLoadPreset(playablePresets[nextIdx].id);
    setIsPlaying(true);
  };

  const handleClearLoop = () => {
    setPattern(createEmptyPattern());
    setBassSteps(createEmptyBassSteps());
    setMelodyLoopEnabled(false);
    showToast('LOOP LIMPIADO');
  };

  const handleToggleSessionRecord = () => {
    ensureAudioReady();
    if (isRecordingSession) {
      const result = audioEngine.stopSessionRecording();
      setIsRecordingSession(false);
      if (result) {
        const blobUrl = URL.createObjectURL(result.blob);
        const clip: RecordedClip = {
          id: `rec-${Date.now()}`,
          name: `AirDeck Mix #${recordings.length + 1}`,
          kind: 'session',
          createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          durationSec: result.durationSec,
          blobUrl,
        };
        setRecordings((prev) => [clip, ...prev]);
        setOpenDrawer('mixer');
        showToast(`MEZCLA WAV GUARDADA (${result.durationSec.toFixed(1)}s)`);
      }
    } else {
      audioEngine.startSessionRecording();
      setIsRecordingSession(true);
      showToast('GRABANDO MEZCLA MAESTRA EN WAV...');
    }
  };

  const handleTriggerCustomPad = (padIndex: number) => {
    ensureAudioReady();
    const pad = customPadsRef.current[padIndex];
    if (!pad?.audioBuffer) return;
    audioEngine.triggerCustomSample(pad.audioBuffer, {
      gain: pad.gain,
      playbackRate: pad.playbackRate,
    });
  };

  const handleUploadSampleToPad = async (padIndex: number, file: File) => {
    ensureAudioReady();
    const audioBuffer = await audioEngine.decodeAudioFile(file);
    const peaks = computeWaveformPeaks(audioBuffer, 32);
    setCustomPads((prev) =>
      prev.map((pad) =>
        pad.id === padIndex
          ? {
              ...pad,
              name: file.name.replace(/\.[^.]+$/, ''),
              source: 'file',
              durationSec: audioBuffer.duration,
              waveformPeaks: peaks,
              audioBuffer,
            }
          : pad
      )
    );
  };

  const handleRecordMicToPad = (padIndex: number, buffer: AudioBuffer, label: string) => {
    const peaks = computeWaveformPeaks(buffer, 32);
    setCustomPads((prev) =>
      prev.map((pad) =>
        pad.id === padIndex
          ? {
              ...pad,
              name: label,
              source: 'mic',
              durationSec: buffer.duration,
              waveformPeaks: peaks,
              audioBuffer: buffer,
            }
          : pad
      )
    );
  };

  const handleSaveRawMicToFirstAvailablePad = (buffer: AudioBuffer, label: string) => {
    const emptySlot = customPads.find((p) => !p.audioBuffer);
    handleRecordMicToPad(emptySlot ? emptySlot.id : 0, buffer, label);
  };

  const loopInstName =
    REAL_MELODIC_INSTRUMENTS.find((i) => i.id === melodyLoopInstrumentId)?.name ??
    melodyLoopInstrumentId;

  return (
    <div
      onTouchStart={(e) => {
        if (openDrawer) return;
        const t = e.touches[0];
        touchStartRef.current = { x: t.clientX, y: t.clientY };
      }}
      onTouchEnd={(e) => {
        if (openDrawer || !touchStartRef.current) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - touchStartRef.current.x;
        const dy = Math.abs(t.clientY - touchStartRef.current.y);
        touchStartRef.current = null;
        if (Math.abs(dx) > 65 && dy < 80) {
          switchDeckByDelta(dx < 0 ? 1 : -1);
        }
      }}
    >
      <ArStageHud
        activeDeck={activeDeck}
        onSelectDeck={setActiveDeck}
        cameraEnabled={cameraEnabled}
        onToggleCamera={() => {
          ensureAudioReady();
          setCameraEnabled((c) => !c);
        }}
        bpm={bpm}
        onChangeBpm={setBpm}
        isPlaying={isPlaying}
        isOverdubbing={isOverdubbing}
        currentStep={currentStep}
        onToggleLoopCenter={handleToggleLoopCenter}
        onTogglePlay={() => {
          ensureAudioReady();
          setIsPlaying((p) => !p);
        }}
        onClearLoop={handleClearLoop}
        onCycleGroove={handleCycleGroove}
        selectedKitId={selectedKitId}
        onSelectKit={handleSelectKit}
        selectedBassId={selectedBassId}
        onSelectBass={handleSelectBass}
        selectedInstrumentId={selectedInstrumentId}
        onSelectInstrument={handleSelectInstrument}
        pads={pads}
        quadrantFlashes={quadrantFlashes}
        onTriggerQuadrant={handleTriggerQuadrant}
        fx={fx}
        onChangeFx={handleChangeFx}
        onGestureEvent={handleGestureEvent}
        engineStatus={engineStatus}
        isRecordingSession={isRecordingSession}
        onToggleSessionRecord={handleToggleSessionRecord}
        onOpenDrawer={(drawer) => {
          ensureAudioReady();
          setOpenDrawer(drawer);
        }}
        melodyLoopCount={melodyLoopNotes.length}
        melodyLoopEnabled={melodyLoopEnabled}
        onToggleMelodyLoop={() => {
          ensureAudioReady();
          setMelodyLoopEnabled((v) => !v);
        }}
      />

      {/* Slide-Over Frosted Studio Drawers (keep full power accessible without cluttering the AR stage) */}
      {openDrawer && (
        <div
          className="studio-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenDrawer(null);
          }}
        >
          <section className="studio-drawer" aria-label="Panel de estudio">
            <header className="studio-drawer-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 className="panel-heading" style={{ margin: 0 }}>
                  {openDrawer === 'mic'
                    ? 'Micrófono → Instrumento y Ritmo Real'
                    : openDrawer === 'mixer'
                    ? 'DJ Mixer, FX & Grabaciones WAV'
                    : 'Biblioteca Real, Secuenciador & Custom Sampler'}
                </h2>
                {openDrawer === 'studio' && (
                  <div className="mode-switch">
                    <button
                      type="button"
                      className={`mode-switch-btn ${studioTab === 'library' ? 'is-active' : ''}`}
                      onClick={() => setStudioTab('library')}
                    >
                      Instrumentos y Custom Pads
                    </button>
                    <button
                      type="button"
                      className={`mode-switch-btn ${studioTab === 'sequencer' ? 'is-active' : ''}`}
                      onClick={() => setStudioTab('sequencer')}
                    >
                      Secuenciador 16 Pasos
                    </button>
                  </div>
                )}
              </div>

              <button
                id="btn-close-drawer"
                type="button"
                className="hw-btn compact"
                onClick={() => setOpenDrawer(null)}
              >
                <X size={15} />
                Volver a Cámara AR
              </button>
            </header>

            <div className="studio-drawer-body">
              {openDrawer === 'mic' && (
                <MicToInstrumentDeck
                  bpm={bpm}
                  selectedInstrumentId={selectedInstrumentId}
                  onSelectInstrument={handleSelectInstrument}
                  engineStatus={engineStatus}
                  transcribedNotes={transcribedNotes}
                  onChangeTranscribedNotes={setTranscribedNotes}
                  onSendMelodyToLoop={(notes, instId) => {
                    setMelodyLoopNotes(notes);
                    setMelodyLoopInstrumentId(instId);
                    setMelodyLoopEnabled(true);
                    setIsPlaying(true);
                    setOpenDrawer(null);
                    setActiveDeck('melody');
                    showToast('MELODÍA ENVIADA AL LOOP AR');
                  }}
                  onApplyRhythmToBeatDeck={(steps) => {
                    setPattern(steps);
                    setIsPlaying(true);
                    setOpenDrawer(null);
                    setActiveDeck('beats');
                    showToast('RITMO DE MIC APLICADO A BEATS');
                  }}
                  onSaveRawMicToCustomPad={handleSaveRawMicToFirstAvailablePad}
                />
              )}

              {openDrawer === 'mixer' && (
                <MixerLooperDeck
                  fx={fx}
                  onChangeFx={handleChangeFx}
                  onResetFx={handleResetFx}
                  mixer={mixer}
                  onChangeMixer={handleChangeMixer}
                  melodyLoopNotes={melodyLoopNotes}
                  melodyLoopInstrumentName={loopInstName}
                  melodyLoopEnabled={melodyLoopEnabled}
                  onToggleMelodyLoop={() => setMelodyLoopEnabled((v) => !v)}
                  isRecordingSession={isRecordingSession}
                  onToggleSessionRecord={handleToggleSessionRecord}
                  recordings={recordings}
                  cameraEnabled={cameraEnabled}
                />
              )}

              {openDrawer === 'studio' && studioTab === 'library' && (
                <SoundLibraryDeck
                  selectedInstrumentId={selectedInstrumentId}
                  onSelectInstrument={handleSelectInstrument}
                  engineStatus={engineStatus}
                  customPads={customPads}
                  onUploadSampleToPad={handleUploadSampleToPad}
                  onRecordMicToPad={handleRecordMicToPad}
                  onTriggerCustomPad={handleTriggerCustomPad}
                  onUpdateCustomPad={(padIndex, patch) => {
                    setCustomPads((prev) =>
                      prev.map((p) => (p.id === padIndex ? { ...p, ...patch } : p))
                    );
                  }}
                  onClearCustomPad={(padIndex) => {
                    setCustomPads((prev) =>
                      prev.map((p) =>
                        p.id === padIndex
                          ? {
                              ...p,
                              name: `Slot Vacío #${padIndex + 1}`,
                              source: 'empty',
                              durationSec: 0,
                              waveformPeaks: [],
                              audioBuffer: null,
                            }
                          : p
                      )
                    );
                  }}
                />
              )}

              {openDrawer === 'studio' && studioTab === 'sequencer' && (
                <BeatDeck
                  pads={pads}
                  selectedKitId={selectedKitId}
                  onSelectKit={handleSelectKit}
                  engineStatus={engineStatus}
                  activePadFlashes={activePadFlashes}
                  onTriggerPad={handleTriggerDrumPad}
                  pattern={pattern}
                  onToggleStep={(padIndex, stepIndex) => {
                    ensureAudioReady();
                    setPattern((prev) =>
                      prev.map((row, r) =>
                        r === padIndex ? row.map((v, s) => (s === stepIndex ? !v : v)) : row
                      )
                    );
                  }}
                  onLoadPreset={handleLoadPreset}
                  onClearPattern={() => setPattern(createEmptyPattern())}
                  currentStep={currentStep}
                  isPlaying={isPlaying}
                  isOverdubbing={isOverdubbing}
                  handCursors={[]}
                  isActiveDeck={false}
                />
              )}
            </div>
          </section>
        </div>
      )}

      {toastText && (
        <div className="swipe-toast" role="status" aria-live="polite">
          {toastText}
        </div>
      )}
    </div>
  );
}
