import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CustomSamplePad,
  DeckId,
  DjFxState,
  DrumPadConfig,
  EngineLoadStatus,
  GestureEvent,
  HandCursorState,
  MusicalNoteEvent,
  RecordedClip,
  TrackMixerState,
} from './types/studio';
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
import { TopTransportBar } from './components/TopTransportBar';
import { DeckNavigator } from './components/DeckNavigator';
import { STUDIO_DECKS } from './types/decks';
import { CameraHud } from './components/CameraHud';
import { BeatDeck } from './components/BeatDeck';
import { MixerLooperDeck } from './components/MixerLooperDeck';
import { MicToInstrumentDeck } from './components/MicToInstrumentDeck';
import { SoundLibraryDeck } from './components/SoundLibraryDeck';

const INITIAL_FX: DjFxState = {
  filterPosition: 0,
  filterResonance: 2.2,
  delayMix: 0.14,
  delayFeedback: 0.34,
  delayDivision: '1/8',
  reverbMix: 0.2,
  masterVolume: 0.92,
};

const INITIAL_MIXER: TrackMixerState = {
  drumsVolume: 0.95,
  drumsMuted: false,
  melodyVolume: 0.88,
  melodyMuted: false,
  samplerVolume: 0.92,
  samplerMuted: false,
};

const PAD_KEY_MAP: Record<string, number> = {
  a: 0,
  s: 1,
  d: 2,
  f: 3,
  g: 4,
  h: 5,
  j: 6,
  k: 7,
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

export default function App() {
  const [activeDeckIndex, setActiveDeckIndex] = useState(0);
  const [swipeToast, setSwipeToast] = useState<string | null>(null);

  // Audio & Instrument state
  const [selectedKitId, setSelectedKitId] = useState('TR-808');
  const [selectedInstrumentId, setSelectedInstrumentId] = useState('grand-piano');
  const [pads, setPads] = useState<DrumPadConfig[]>(DEFAULT_DRUM_PADS);
  const [engineStatus, setEngineStatus] = useState<EngineLoadStatus>(audioEngine.getStatus());

  // Sequencer & Transport
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(GROOVE_PRESETS[0].bpm);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [isOverdubbing, setIsOverdubbing] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [pattern, setPattern] = useState<boolean[][]>(() =>
    GROOVE_PRESETS[0].steps.map((row) => [...row])
  );
  const [activePadFlashes, setActivePadFlashes] = useState<Record<number, boolean>>({});

  // DJ FX, Mixer & Session Recorder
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

  // Camera & Hand Gestures
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [handCursors, setHandCursors] = useState<HandCursorState[]>([]);

  // Refs for low-latency clock & gesture callbacks
  const patternRef = useRef(pattern);
  const currentStepRef = useRef(currentStep);
  const isPlayingRef = useRef(isPlaying);
  const isOverdubbingRef = useRef(isOverdubbing);
  const metronomeRef = useRef(metronomeOn);
  const melodyLoopEnabledRef = useRef(melodyLoopEnabled);
  const melodyLoopNotesRef = useRef(melodyLoopNotes);
  const melodyLoopInstrumentIdRef = useRef(melodyLoopInstrumentId);
  const customPadsRef = useRef(customPads);
  const activeDeckRef = useRef<DeckId>(STUDIO_DECKS[0].id);
  const tapTimesRef = useRef<number[]>([]);
  const audioBootedRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    patternRef.current = pattern;
  }, [pattern]);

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
    metronomeRef.current = metronomeOn;
  }, [metronomeOn]);

  useEffect(() => {
    melodyLoopEnabledRef.current = melodyLoopEnabled;
    melodyLoopNotesRef.current = melodyLoopNotes;
    melodyLoopInstrumentIdRef.current = melodyLoopInstrumentId;
  }, [melodyLoopEnabled, melodyLoopNotes, melodyLoopInstrumentId]);

  useEffect(() => {
    customPadsRef.current = customPads;
  }, [customPads]);

  useEffect(() => {
    activeDeckRef.current = STUDIO_DECKS[activeDeckIndex].id;
  }, [activeDeckIndex]);

  // Subscribe to singleton audio engine load status & mapped kit pads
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

  const showToast = useCallback((text: string) => {
    setSwipeToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setSwipeToast(null), 1600);
  }, []);

  const selectDeck = useCallback(
    (nextIndex: number, viaGesture = false) => {
      const clamped = Math.max(0, Math.min(STUDIO_DECKS.length - 1, nextIndex));
      setActiveDeckIndex(clamped);
      if (viaGesture) {
        const meta = STUDIO_DECKS[clamped];
        showToast(`SWIPE → ${meta.num} ${meta.title.toUpperCase()}`);
      }
    },
    [showToast]
  );

  const flashPad = useCallback((padIndex: number) => {
    setActivePadFlashes((prev) => ({ ...prev, [padIndex]: true }));
    window.setTimeout(() => {
      setActivePadFlashes((prev) => ({ ...prev, [padIndex]: false }));
    }, 130);
  }, []);

  const handleTriggerDrumPad = useCallback(
    (padIndex: number, velocity = 0.92) => {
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

  const handleTriggerCustomPad = useCallback(
    (padIndex: number) => {
      ensureAudioReady();
      const pad = customPadsRef.current[padIndex];
      if (!pad?.audioBuffer) return;
      audioEngine.triggerCustomSample(pad.audioBuffer, {
        gain: pad.gain,
        playbackRate: pad.playbackRate,
      });
    },
    [ensureAudioReady]
  );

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

  // Keep delay tempo synchronized when BPM changes
  useEffect(() => {
    audioEngine.applyFxState(fx, bpm);
  }, [bpm, fx]);

  // 16-Step Sequencer & Melodic Loop Clock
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
        }
      }

      if (metronomeRef.current && step % 4 === 0) {
        audioEngine.triggerMetronomeTick(step === 0);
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
    return () => {
      window.clearInterval(timer);
    };
  }, [isPlaying, bpm, ensureAudioReady, flashPad]);

  // Handle Webcam Gesture Events
  const handleGestureEvent = useCallback(
    (event: GestureEvent) => {
      if (event.type === 'swipe-left') {
        setActiveDeckIndex((prev) => {
          const next = Math.min(STUDIO_DECKS.length - 1, prev + 1);
          const meta = STUDIO_DECKS[next];
          showToast(`SWIPE ← ${meta.num} ${meta.title.toUpperCase()}`);
          return next;
        });
      } else if (event.type === 'swipe-right') {
        setActiveDeckIndex((prev) => {
          const next = Math.max(0, prev - 1);
          const meta = STUDIO_DECKS[next];
          showToast(`SWIPE → ${meta.num} ${meta.title.toUpperCase()}`);
          return next;
        });
      } else if (event.type === 'pad-hit' && event.padIndex !== undefined) {
        if (activeDeckRef.current === 'beats') {
          handleTriggerDrumPad(event.padIndex, event.velocity ?? 0.9);
        } else if (activeDeckRef.current === 'library') {
          handleTriggerCustomPad(event.padIndex);
        }
      } else if (event.type === 'fx-update' && event.fxX !== undefined && event.fxY !== undefined) {
        handleChangeFx({
          filterPosition: Number((event.fxX * 2 - 1).toFixed(2)),
          delayMix: Number((event.fxY * 0.55).toFixed(2)),
          reverbMix: Number((event.fxY * 0.65).toFixed(2)),
        });
      }
    },
    [handleChangeFx, handleTriggerCustomPad, handleTriggerDrumPad, showToast]
  );

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName)) return;

      if (e.code === 'Space') {
        e.preventDefault();
        ensureAudioReady();
        setIsPlaying((p) => !p);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveDeckIndex((i) => Math.min(STUDIO_DECKS.length - 1, i + 1));
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveDeckIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
        setIsOverdubbing((v) => !v);
        return;
      }

      const padIdx = PAD_KEY_MAP[e.key.toLowerCase()];
      if (padIdx !== undefined && !e.repeat) {
        handleTriggerDrumPad(padIdx, 0.94);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [ensureAudioReady, handleTriggerDrumPad]);

  const handleTapTempo = () => {
    const now = performance.now();
    const list = tapTimesRef.current.filter((t) => now - t < 2400);
    list.push(now);
    tapTimesRef.current = list;
    if (list.length >= 2) {
      let sum = 0;
      for (let i = 1; i < list.length; i++) sum += list[i] - list[i - 1];
      const avgMs = sum / (list.length - 1);
      const nextBpm = Math.max(60, Math.min(180, Math.round(60000 / avgMs)));
      setBpm(nextBpm);
    }
  };

  const handleSelectKit = (kitId: string) => {
    ensureAudioReady();
    setSelectedKitId(kitId);
    void audioEngine.loadDrumKit(kitId);
  };

  const handleSelectInstrument = (instrumentId: string) => {
    ensureAudioReady();
    setSelectedInstrumentId(instrumentId);
    void audioEngine.loadMelodicInstrument(instrumentId);
  };

  const handleToggleStep = (padIndex: number, stepIndex: number) => {
    ensureAudioReady();
    setPattern((prev) =>
      prev.map((row, r) =>
        r === padIndex ? row.map((v, s) => (s === stepIndex ? !v : v)) : row
      )
    );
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
        showToast(`MEZCLA WAV GUARDADA (${result.durationSec.toFixed(1)}s)`);
        selectDeck(1);
      }
    } else {
      audioEngine.startSessionRecording();
      setIsRecordingSession(true);
      showToast('GRABANDO SESIÓN MAESTRA EN WAV...');
    }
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
    const targetId = emptySlot ? emptySlot.id : 0;
    handleRecordMicToPad(targetId, buffer, label);
  };

  const activeDeck = STUDIO_DECKS[activeDeckIndex].id;
  const loopInstName =
    REAL_MELODIC_INSTRUMENTS.find((i) => i.id === melodyLoopInstrumentId)?.name ??
    melodyLoopInstrumentId;

  return (
    <div className="studio-shell">
      <TopTransportBar
        isPlaying={isPlaying}
        onTogglePlay={() => {
          ensureAudioReady();
          setIsPlaying((p) => !p);
        }}
        bpm={bpm}
        onChangeBpm={setBpm}
        onTapTempo={handleTapTempo}
        metronomeOn={metronomeOn}
        onToggleMetronome={() => {
          ensureAudioReady();
          setMetronomeOn((m) => !m);
        }}
        isOverdubbing={isOverdubbing}
        onToggleOverdub={() => setIsOverdubbing((v) => !v)}
        isRecordingSession={isRecordingSession}
        onToggleSessionRecord={handleToggleSessionRecord}
        cameraEnabled={cameraEnabled}
        onToggleCamera={() => {
          ensureAudioReady();
          setCameraEnabled((c) => !c);
        }}
        engineStatus={engineStatus}
      />

      <DeckNavigator
        activeIndex={activeDeckIndex}
        onSelectDeck={(idx) => selectDeck(idx)}
        onPrev={() => selectDeck(activeDeckIndex - 1)}
        onNext={() => selectDeck(activeDeckIndex + 1)}
        cameraEnabled={cameraEnabled}
      />

      <main
        className="deck-viewport"
        onTouchStart={(e) => {
          const touch = e.touches[0];
          touchStartRef.current = { x: touch.clientX, y: touch.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const touch = e.changedTouches[0];
          const dx = touch.clientX - touchStartRef.current.x;
          const dy = Math.abs(touch.clientY - touchStartRef.current.y);
          touchStartRef.current = null;
          if (Math.abs(dx) > 65 && dy < 75) {
            if (dx < 0) selectDeck(activeDeckIndex + 1, true);
            else selectDeck(activeDeckIndex - 1, true);
          }
        }}
      >
        <div
          className="deck-track"
          style={{ transform: `translateX(-${activeDeckIndex * 25}%)` }}
        >
          {/* Slide 1: Beat Deck */}
          <div className="deck-slide">
            <BeatDeck
              pads={pads}
              selectedKitId={selectedKitId}
              onSelectKit={handleSelectKit}
              engineStatus={engineStatus}
              activePadFlashes={activePadFlashes}
              onTriggerPad={handleTriggerDrumPad}
              pattern={pattern}
              onToggleStep={handleToggleStep}
              onLoadPreset={handleLoadPreset}
              onClearPattern={() => setPattern(createEmptyPattern())}
              currentStep={currentStep}
              isPlaying={isPlaying}
              isOverdubbing={isOverdubbing}
              handCursors={handCursors}
              isActiveDeck={activeDeck === 'beats'}
            />
          </div>

          {/* Slide 2: DJ Mixer & Gesture FX */}
          <div className="deck-slide">
            <MixerLooperDeck
              fx={fx}
              onChangeFx={handleChangeFx}
              onResetFx={handleResetFx}
              mixer={mixer}
              onChangeMixer={handleChangeMixer}
              melodyLoopNotes={melodyLoopNotes}
              melodyLoopInstrumentName={loopInstName}
              melodyLoopEnabled={melodyLoopEnabled}
              onToggleMelodyLoop={() => {
                ensureAudioReady();
                setMelodyLoopEnabled((v) => !v);
              }}
              isRecordingSession={isRecordingSession}
              onToggleSessionRecord={handleToggleSessionRecord}
              recordings={recordings}
              cameraEnabled={cameraEnabled}
            />
          </div>

          {/* Slide 3: Mic-to-Instrument Studio */}
          <div className="deck-slide">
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
              }}
              onApplyRhythmToBeatDeck={(steps) => {
                setPattern(steps);
                selectDeck(0);
                setIsPlaying(true);
              }}
              onSaveRawMicToCustomPad={handleSaveRawMicToFirstAvailablePad}
            />
          </div>

          {/* Slide 4: Sound Library & Custom Sampler */}
          <div className="deck-slide">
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
          </div>
        </div>
      </main>

      <CameraHud
        enabled={cameraEnabled}
        activeDeck={activeDeck}
        onClose={() => setCameraEnabled(false)}
        onCursorsUpdate={setHandCursors}
        onGestureEvent={handleGestureEvent}
      />

      {swipeToast && (
        <div className="swipe-toast" role="status" aria-live="polite">
          {swipeToast}
        </div>
      )}
    </div>
  );
}
