import {
  CacheStorage,
  DrumMachine,
  ElectricPiano,
  Mallet,
  Soundfont,
  SplendidGrandPiano,
} from 'smplr';
import type {
  DjFxState,
  DrumPadConfig,
  EngineLoadStatus,
  MelodicInstrumentDefinition,
  MusicalNoteEvent,
  TrackMixerState,
} from '../types/studio';
import {
  DEFAULT_DRUM_PADS,
  REAL_DRUM_KITS,
  REAL_MELODIC_INSTRUMENTS,
  resolveKitPadMapping,
} from './soundCatalog';
import { encodeWav16 } from './wavEncoder';

type PlayableMelodicInstrument =
  | SplendidGrandPiano
  | ElectricPiano
  | Mallet
  | Soundfont;

type StatusListener = (status: EngineLoadStatus) => void;
type PadMappingListener = (pads: DrumPadConfig[]) => void;

/**
 * AirDeck Master Audio Engine.
 * Uses exclusively real multi-sampled drum kits & real SoundFont/studio instruments via `smplr`,
 * plus custom user AudioBuffer samples. No random synthesized oscillator sounds.
 */
class AirDeckAudioEngine {
  private ctx: AudioContext | null = null;
  private storage: CacheStorage | null = null;

  // Mixing buses
  private drumsBus: GainNode | null = null;
  private melodyBus: GainNode | null = null;
  private samplerBus: GainNode | null = null;
  private preFxSum: GainNode | null = null;

  // DJ FX Chain
  private djFilter: BiquadFilterNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedbackGain: GainNode | null = null;
  private delayWetGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  // Live session WAV recorder nodes
  private recordProcessor: ScriptProcessorNode | null = null;
  private isRecordingSession = false;
  private recordedLeft: Float32Array[] = [];
  private recordedRight: Float32Array[] = [];

  // Cached real smplr instruments
  private drumKitCache = new Map<string, DrumMachine>();
  private drumKitPadsCache = new Map<string, DrumPadConfig[]>();
  private melodicCache = new Map<string, PlayableMelodicInstrument>();

  private activeDrumKitId = 'TR-808';
  private activeDrumKit: DrumMachine | null = null;
  private activePads: DrumPadConfig[] = DEFAULT_DRUM_PADS;

  private activeBassInstrumentId = 'slap-bass';
  private activeBassInstrument: PlayableMelodicInstrument | null = null;

  private activeInstrumentId = 'grand-piano';
  private activeInstrument: PlayableMelodicInstrument | null = null;

  private activeBpm = 112;
  private fxState: DjFxState = {
    filterPosition: 0,
    filterResonance: 2.2,
    delayMix: 0.14,
    delayFeedback: 0.34,
    delayDivision: '1/8',
    reverbMix: 0.2,
    masterVolume: 0.92,
  };

  private mixerState: TrackMixerState = {
    drumsVolume: 0.95,
    drumsMuted: false,
    melodyVolume: 0.88,
    melodyMuted: false,
    samplerVolume: 0.92,
    samplerMuted: false,
  };

  private status: EngineLoadStatus = {
    drumKitId: 'TR-808',
    drumKitReady: false,
    drumKitProgress: 0,
    bassInstrumentId: 'slap-bass',
    bassReady: false,
    instrumentId: 'grand-piano',
    instrumentReady: false,
    instrumentProgress: 0,
    error: null,
  };

  private statusListeners = new Set<StatusListener>();
  private padListeners = new Set<PadMappingListener>();
  private scheduledTimeouts: number[] = [];

  public getAudioContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildMasterAudioGraph(this.ctx);
      if (typeof caches !== 'undefined') {
        try {
          this.storage = new CacheStorage();
        } catch {
          this.storage = null;
        }
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getStatus(): EngineLoadStatus {
    return { ...this.status };
  }

  public getActivePads(): DrumPadConfig[] {
    return this.activePads;
  }

  public subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public subscribePads(listener: PadMappingListener): () => void {
    this.padListeners.add(listener);
    listener(this.activePads);
    return () => {
      this.padListeners.delete(listener);
    };
  }

  private emitStatus(patch: Partial<EngineLoadStatus>): void {
    this.status = { ...this.status, ...patch };
    const snap = this.getStatus();
    this.statusListeners.forEach((fn) => fn(snap));
  }

  private emitPads(pads: DrumPadConfig[]): void {
    this.activePads = pads;
    this.padListeners.forEach((fn) => fn(pads));
  }

  private buildMasterAudioGraph(ctx: AudioContext): void {
    this.drumsBus = ctx.createGain();
    this.melodyBus = ctx.createGain();
    this.samplerBus = ctx.createGain();
    this.preFxSum = ctx.createGain();

    this.drumsBus.connect(this.preFxSum);
    this.melodyBus.connect(this.preFxSum);
    this.samplerBus.connect(this.preFxSum);

    // Master DJ Filter (Bi-directional LPF <-> Neutral <-> HPF)
    this.djFilter = ctx.createBiquadFilter();
    this.djFilter.type = 'lowpass';
    this.djFilter.frequency.value = 20000;
    this.djFilter.Q.value = 1.0;

    // Tempo-synced Stereo Delay Send
    this.delayNode = ctx.createDelay(2.0);
    this.delayNode.delayTime.value = 0.26;
    this.delayFeedbackGain = ctx.createGain();
    this.delayFeedbackGain.gain.value = 0.34;
    this.delayWetGain = ctx.createGain();
    this.delayWetGain.gain.value = 0.14;

    const delayToneFilter = ctx.createBiquadFilter();
    delayToneFilter.type = 'lowpass';
    delayToneFilter.frequency.value = 3400;

    this.delayNode.connect(delayToneFilter);
    delayToneFilter.connect(this.delayFeedbackGain);
    this.delayFeedbackGain.connect(this.delayNode);
    delayToneFilter.connect(this.delayWetGain);

    // Studio Room Impulse Response Reverb
    this.reverbConvolver = ctx.createConvolver();
    this.reverbConvolver.buffer = this.createStudioImpulseResponse(ctx, 2.1, 2.6);
    this.reverbWetGain = ctx.createGain();
    this.reverbWetGain.gain.value = 0.2;
    this.reverbConvolver.connect(this.reverbWetGain);

    // Master Limiter/Compressor
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.18;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.fxState.masterVolume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;

    // Routing: preFxSum -> djFilter -> (dry + delay + reverb) -> compressor -> masterGain -> analyser -> destination
    this.preFxSum.connect(this.djFilter);
    this.djFilter.connect(this.compressor);
    this.djFilter.connect(this.delayNode);
    this.djFilter.connect(this.reverbConvolver);
    this.delayWetGain.connect(this.compressor);
    this.reverbWetGain.connect(this.compressor);

    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.applyMixerState(this.mixerState);
    this.applyFxState(this.fxState, this.activeBpm);
  }

  /**
   * Generates a natural stereo room impulse response for the Web Audio ConvolverNode.
   * (This is acoustic room reverb convolution, not a sound source.)
   */
  private createStudioImpulseResponse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  public async initializeDefaults(): Promise<void> {
    this.getAudioContext();
    await Promise.all([
      this.loadDrumKit(this.activeDrumKitId),
      this.loadBassInstrument(this.activeBassInstrumentId),
      this.loadMelodicInstrument(this.activeInstrumentId),
    ]);
  }

  public async loadBassInstrument(instrumentId: string): Promise<void> {
    const ctx = this.getAudioContext();
    const def: MelodicInstrumentDefinition =
      REAL_MELODIC_INSTRUMENTS.find((item) => item.id === instrumentId) ??
      REAL_MELODIC_INSTRUMENTS.find((item) => item.id === 'slap-bass') ??
      REAL_MELODIC_INSTRUMENTS[0];
    this.activeBassInstrumentId = def.id;

    const cached = this.melodicCache.get(def.id);
    if (cached) {
      this.activeBassInstrument = cached;
      this.emitStatus({ bassInstrumentId: def.id, bassReady: true });
      return;
    }

    this.emitStatus({ bassInstrumentId: def.id, bassReady: false });

    try {
      const destination = this.melodyBus ?? ctx.destination;
      const instance = new Soundfont(ctx, {
        instrument: def.smplrInstrument,
        kit: def.kit ?? 'MusyngKite',
        destination,
        storage: this.storage ?? undefined,
      });
      await instance.load;
      this.melodicCache.set(def.id, instance);
      if (this.activeBassInstrumentId === def.id) {
        this.activeBassInstrument = instance;
        this.emitStatus({ bassInstrumentId: def.id, bassReady: true });
      }
    } catch {
      this.emitStatus({ bassReady: false });
    }
  }

  public playBassNote(
    midi: number,
    options?: { velocity?: number; durationSec?: number; time?: number }
  ): void {
    const ctx = this.getAudioContext();
    if (!this.activeBassInstrument) {
      void this.loadBassInstrument(this.activeBassInstrumentId);
      return;
    }
    this.activeBassInstrument.start({
      note: Math.max(28, Math.min(64, midi)),
      velocity: Math.max(30, Math.min(127, Math.round(options?.velocity ?? 108))),
      duration: Math.max(0.14, options?.durationSec ?? 0.45),
      time: options?.time ?? ctx.currentTime,
    });
  }

  public async loadDrumKit(kitId: string): Promise<DrumPadConfig[]> {
    const ctx = this.getAudioContext();
    const def = REAL_DRUM_KITS.find((k) => k.id === kitId) ?? REAL_DRUM_KITS[0];
    this.activeDrumKitId = def.id;

    const cached = this.drumKitCache.get(def.id);
    if (cached) {
      this.activeDrumKit = cached;
      const pads = this.drumKitPadsCache.get(def.id) ?? DEFAULT_DRUM_PADS;
      this.emitPads(pads);
      this.emitStatus({
        drumKitId: def.id,
        drumKitReady: true,
        drumKitProgress: 100,
        error: null,
      });
      return pads;
    }

    this.emitStatus({
      drumKitId: def.id,
      drumKitReady: false,
      drumKitProgress: 10,
      error: null,
    });

    try {
      const kit = new DrumMachine(ctx, {
        instrument: def.smplrName,
        destination: this.drumsBus ?? ctx.destination,
        storage: this.storage ?? undefined,
        onLoadProgress: (progress) => {
          const pct = progress.total > 0 ? Math.round((progress.loaded / progress.total) * 100) : 50;
          this.emitStatus({ drumKitProgress: Math.min(99, pct) });
        },
      });
      await kit.load;

      const groups = kit.getGroupNames();
      const mappedPads = resolveKitPadMapping(groups);

      this.drumKitCache.set(def.id, kit);
      this.drumKitPadsCache.set(def.id, mappedPads);

      if (this.activeDrumKitId === def.id) {
        this.activeDrumKit = kit;
        this.emitPads(mappedPads);
        this.emitStatus({
          drumKitId: def.id,
          drumKitReady: true,
          drumKitProgress: 100,
          error: null,
        });
      }
      return mappedPads;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error cargando kit de batería real';
      this.emitStatus({
        drumKitReady: false,
        error: `No se pudo cargar ${def.name}: ${message}`,
      });
      return this.activePads;
    }
  }

  public async loadMelodicInstrument(instrumentId: string): Promise<void> {
    const ctx = this.getAudioContext();
    const def: MelodicInstrumentDefinition =
      REAL_MELODIC_INSTRUMENTS.find((item) => item.id === instrumentId) ?? REAL_MELODIC_INSTRUMENTS[0];
    this.activeInstrumentId = def.id;

    const cached = this.melodicCache.get(def.id);
    if (cached) {
      this.activeInstrument = cached;
      this.emitStatus({
        instrumentId: def.id,
        instrumentReady: true,
        instrumentProgress: 100,
        error: null,
      });
      return;
    }

    this.emitStatus({
      instrumentId: def.id,
      instrumentReady: false,
      instrumentProgress: 10,
      error: null,
    });

    try {
      const destination = this.melodyBus ?? ctx.destination;
      const onLoadProgress = (progress: { loaded: number; total: number }) => {
        const pct = progress.total > 0 ? Math.round((progress.loaded / progress.total) * 100) : 50;
        this.emitStatus({ instrumentProgress: Math.min(99, pct) });
      };

      let instance: PlayableMelodicInstrument;
      if (def.engine === 'piano') {
        instance = new SplendidGrandPiano(ctx, {
          destination,
          storage: this.storage ?? undefined,
          onLoadProgress,
        });
      } else if (def.engine === 'electricPiano') {
        instance = new ElectricPiano(ctx, {
          instrument: def.smplrInstrument,
          destination,
          storage: this.storage ?? undefined,
          onLoadProgress,
        });
      } else if (def.engine === 'mallet') {
        instance = new Mallet(ctx, {
          instrument: def.smplrInstrument,
          destination,
          storage: this.storage ?? undefined,
          onLoadProgress,
        });
      } else {
        instance = new Soundfont(ctx, {
          instrument: def.smplrInstrument,
          kit: def.kit ?? 'MusyngKite',
          destination,
          storage: this.storage ?? undefined,
          onLoadProgress,
        });
      }

      await instance.load;
      this.melodicCache.set(def.id, instance);

      if (this.activeInstrumentId === def.id) {
        this.activeInstrument = instance;
        this.emitStatus({
          instrumentId: def.id,
          instrumentReady: true,
          instrumentProgress: 100,
          error: null,
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error cargando instrumento real';
      this.emitStatus({
        instrumentReady: false,
        error: `No se pudo cargar ${def.name}: ${message}`,
      });
    }
  }

  public triggerDrumPad(padIndex: number, velocity = 0.9, time?: number): void {
    const ctx = this.getAudioContext();
    if (!this.activeDrumKit) {
      void this.loadDrumKit(this.activeDrumKitId);
      return;
    }
    const pad = this.activePads[padIndex];
    if (!pad) return;
    const midiVel = Math.max(15, Math.min(127, Math.round(velocity * 127)));
    this.activeDrumKit.start({
      note: pad.sampleName,
      velocity: midiVel,
      time: time ?? ctx.currentTime,
    });
  }

  /**
   * Plays a subtle real drum rim/clave click for metronome using the active real drum kit
   * (no synthetic oscillator beeps).
   */
  public triggerMetronomeTick(accent: boolean, time?: number): void {
    const ctx = this.getAudioContext();
    if (!this.activeDrumKit) return;
    const padIndex = accent ? 7 : 3;
    const pad = this.activePads[padIndex] ?? this.activePads[0];
    if (!pad) return;
    this.activeDrumKit.start({
      note: pad.sampleName,
      velocity: accent ? 74 : 42,
      time: time ?? ctx.currentTime,
    });
  }

  public playMelodicNote(
    midi: number,
    options?: { velocity?: number; durationSec?: number; time?: number; octaveShift?: number }
  ): void {
    const ctx = this.getAudioContext();
    if (!this.activeInstrument) {
      void this.loadMelodicInstrument(this.activeInstrumentId);
      return;
    }
    const def = REAL_MELODIC_INSTRUMENTS.find((i) => i.id === this.activeInstrumentId);
    const shift = options?.octaveShift ?? def?.defaultOctaveShift ?? 0;
    const shiftedMidi = Math.max(24, Math.min(108, midi + shift * 12));
    this.activeInstrument.start({
      note: shiftedMidi,
      velocity: Math.max(18, Math.min(127, Math.round(options?.velocity ?? 96))),
      duration: Math.max(0.08, options?.durationSec ?? 0.6),
      time: options?.time ?? ctx.currentTime,
    });
  }

  public stopScheduledMelodies(): void {
    this.scheduledTimeouts.forEach((id) => window.clearTimeout(id));
    this.scheduledTimeouts = [];
    this.activeInstrument?.stop();
  }

  public async playMelodySequence(
    notes: MusicalNoteEvent[],
    options?: {
      instrumentId?: string;
      tempoScale?: number;
      octaveShift?: number;
      onNoteActive?: (noteId: string | null) => void;
      onFinish?: () => void;
    }
  ): Promise<void> {
    this.stopScheduledMelodies();
    if (!notes.length) return;

    if (options?.instrumentId && options.instrumentId !== this.activeInstrumentId) {
      await this.loadMelodicInstrument(options.instrumentId);
    } else if (!this.activeInstrument) {
      await this.loadMelodicInstrument(this.activeInstrumentId);
    }

    const ctx = this.getAudioContext();
    const scale = options?.tempoScale ?? 1;
    const baseTime = ctx.currentTime + 0.05;
    let totalDuration = 0;

    for (const note of notes) {
      const startOffset = note.startSec * scale;
      const dur = Math.max(0.1, note.durationSec * scale);
      totalDuration = Math.max(totalDuration, startOffset + dur);

      this.playMelodicNote(note.midi, {
        velocity: note.velocity,
        durationSec: dur,
        time: baseTime + startOffset,
        octaveShift: options?.octaveShift,
      });

      if (options?.onNoteActive) {
        const startMs = Math.max(0, Math.round((startOffset + 0.04) * 1000));
        const id = window.setTimeout(() => options.onNoteActive?.(note.id), startMs);
        this.scheduledTimeouts.push(id);
      }
    }

    const endId = window.setTimeout(() => {
      options?.onNoteActive?.(null);
      options?.onFinish?.();
    }, Math.round((totalDuration + 0.15) * 1000));
    this.scheduledTimeouts.push(endId);
  }

  public async decodeAudioFile(file: File | Blob): Promise<AudioBuffer> {
    const ctx = this.getAudioContext();
    const arrayBuffer = await file.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  }

  public triggerCustomSample(
    buffer: AudioBuffer,
    options?: { gain?: number; playbackRate?: number; time?: number }
  ): void {
    const ctx = this.getAudioContext();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = Math.max(0.5, Math.min(2.0, options?.playbackRate ?? 1.0));

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0, Math.min(1.5, options?.gain ?? 1.0));

    source.connect(gainNode);
    gainNode.connect(this.samplerBus ?? ctx.destination);
    source.start(options?.time ?? ctx.currentTime);
  }

  public applyFxState(fx: DjFxState, bpm = this.activeBpm): void {
    this.fxState = { ...fx };
    this.activeBpm = bpm;
    if (!this.ctx || !this.djFilter || !this.delayNode || !this.delayFeedbackGain || !this.delayWetGain || !this.reverbWetGain || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const pos = Math.max(-1, Math.min(1, fx.filterPosition));

    if (Math.abs(pos) < 0.05) {
      this.djFilter.type = 'lowpass';
      this.djFilter.frequency.setTargetAtTime(20000, now, 0.02);
      this.djFilter.Q.setTargetAtTime(0.8, now, 0.02);
    } else if (pos < 0) {
      // Sweeps smoothly from 18kHz down to 140Hz (Low-Pass DJ Filter)
      const norm = 1 + pos; // 0..1
      const freq = 140 * Math.pow(18000 / 140, norm);
      this.djFilter.type = 'lowpass';
      this.djFilter.frequency.setTargetAtTime(freq, now, 0.02);
      this.djFilter.Q.setTargetAtTime(fx.filterResonance, now, 0.02);
    } else {
      // Sweeps smoothly from 60Hz up to 5200Hz (High-Pass DJ Filter)
      const freq = 60 * Math.pow(5200 / 60, pos);
      this.djFilter.type = 'highpass';
      this.djFilter.frequency.setTargetAtTime(freq, now, 0.02);
      this.djFilter.Q.setTargetAtTime(fx.filterResonance, now, 0.02);
    }

    const beatSec = 60 / Math.max(50, bpm);
    const divMult = fx.delayDivision === '1/4' ? 1 : fx.delayDivision === '3/16' ? 0.75 : 0.5;
    this.delayNode.delayTime.setTargetAtTime(Math.min(1.8, beatSec * divMult), now, 0.03);
    this.delayFeedbackGain.gain.setTargetAtTime(Math.min(0.75, fx.delayFeedback), now, 0.02);
    this.delayWetGain.gain.setTargetAtTime(Math.min(0.75, fx.delayMix), now, 0.02);
    this.reverbWetGain.gain.setTargetAtTime(Math.min(0.8, fx.reverbMix), now, 0.02);
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1.3, fx.masterVolume)), now, 0.02);
  }

  public applyMixerState(mixer: TrackMixerState): void {
    this.mixerState = { ...mixer };
    if (!this.ctx || !this.drumsBus || !this.melodyBus || !this.samplerBus) return;
    const now = this.ctx.currentTime;
    this.drumsBus.gain.setTargetAtTime(mixer.drumsMuted ? 0 : mixer.drumsVolume, now, 0.015);
    this.melodyBus.gain.setTargetAtTime(mixer.melodyMuted ? 0 : mixer.melodyVolume, now, 0.015);
    this.samplerBus.gain.setTargetAtTime(mixer.samplerMuted ? 0 : mixer.samplerVolume, now, 0.015);
  }

  /**
   * Starts recording the master stereo output bus directly into PCM buffers for lossless 16-bit WAV export.
   */
  public startSessionRecording(): void {
    const ctx = this.getAudioContext();
    if (!this.masterGain || this.isRecordingSession) return;

    this.recordedLeft = [];
    this.recordedRight = [];
    this.isRecordingSession = true;

    const processor = ctx.createScriptProcessor(4096, 2, 2);
    processor.onaudioprocess = (event) => {
      if (!this.isRecordingSession) return;
      const inL = event.inputBuffer.getChannelData(0);
      const inR = event.inputBuffer.numberOfChannels > 1 ? event.inputBuffer.getChannelData(1) : inL;
      this.recordedLeft.push(new Float32Array(inL));
      this.recordedRight.push(new Float32Array(inR));
    };

    const silentSink = ctx.createGain();
    silentSink.gain.value = 0;

    this.masterGain.connect(processor);
    processor.connect(silentSink);
    silentSink.connect(ctx.destination);
    this.recordProcessor = processor;
  }

  public stopSessionRecording(): { blob: Blob; durationSec: number } | null {
    if (!this.isRecordingSession || !this.ctx) return null;
    this.isRecordingSession = false;

    if (this.recordProcessor && this.masterGain) {
      try {
        this.masterGain.disconnect(this.recordProcessor);
        this.recordProcessor.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.recordProcessor = null;
    }

    const totalFrames = this.recordedLeft.reduce((sum, chunk) => sum + chunk.length, 0);
    if (totalFrames === 0) return null;

    const left = new Float32Array(totalFrames);
    const right = new Float32Array(totalFrames);
    let offset = 0;
    for (let i = 0; i < this.recordedLeft.length; i++) {
      left.set(this.recordedLeft[i], offset);
      right.set(this.recordedRight[i], offset);
      offset += this.recordedLeft[i].length;
    }

    const wavBuffer = encodeWav16([left, right], this.ctx.sampleRate);
    const blob = new Blob([wavBuffer], { type: 'audio/wav' });
    const durationSec = totalFrames / this.ctx.sampleRate;

    this.recordedLeft = [];
    this.recordedRight = [];
    return { blob, durationSec };
  }
}

export const audioEngine = new AirDeckAudioEngine();
