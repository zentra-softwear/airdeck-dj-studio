import { audioEngine } from './audioEngine';

export interface MicRecordingResult {
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
  audioBuffer: AudioBuffer;
}

/**
 * Clean Web Audio microphone recorder that captures raw mono Float32 PCM
 * for both real-time level monitoring, Melody/Rhythm DSP transcription,
 * and direct custom pad sampling.
 */
export class MicrophoneRecorder {
  private stream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private recording = false;
  private sampleRate = 44100;

  public isRecording(): boolean {
    return this.recording;
  }

  public async start(onLevel?: (rms: number, waveform: Float32Array) => void): Promise<void> {
    if (this.recording) return;
    const ctx = audioEngine.getAudioContext();
    this.sampleRate = ctx.sampleRate;

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
        video: false,
      });
    } catch {
      // Fallback to default audio constraints if browser rejects raw constraints
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    }

    this.chunks = [];
    this.recording = true;

    this.sourceNode = ctx.createMediaStreamSource(this.stream);
    this.processorNode = ctx.createScriptProcessor(2048, 1, 1);
    this.silentGain = ctx.createGain();
    this.silentGain.gain.value = 0;

    this.processorNode.onaudioprocess = (event) => {
      if (!this.recording) return;
      const input = event.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);
      this.chunks.push(copy);

      if (onLevel) {
        let sq = 0;
        for (let i = 0; i < copy.length; i++) sq += copy[i] * copy[i];
        const rms = Math.min(1, Math.sqrt(sq / copy.length) * 3.2);
        onLevel(rms, copy);
      }
    };

    this.sourceNode.connect(this.processorNode);
    this.processorNode.connect(this.silentGain);
    this.silentGain.connect(ctx.destination);
  }

  public stop(): MicRecordingResult | null {
    if (!this.recording) return null;
    this.recording = false;

    const ctx = audioEngine.getAudioContext();

    try {
      this.sourceNode?.disconnect();
      this.processorNode?.disconnect();
      this.silentGain?.disconnect();
    } catch {
      // ignore disconnect errors
    }

    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.sourceNode = null;
    this.processorNode = null;
    this.silentGain = null;

    const totalLen = this.chunks.reduce((sum, arr) => sum + arr.length, 0);
    if (totalLen === 0) return null;

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const chunk of this.chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }
    this.chunks = [];

    const audioBuffer = ctx.createBuffer(1, merged.length, this.sampleRate);
    audioBuffer.copyToChannel(merged, 0);

    return {
      samples: merged,
      sampleRate: this.sampleRate,
      durationSec: merged.length / this.sampleRate,
      audioBuffer,
    };
  }
}
