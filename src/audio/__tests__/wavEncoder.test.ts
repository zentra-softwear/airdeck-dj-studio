import { describe, expect, it } from 'vitest';
import { encodeWav16 } from '../wavEncoder';

describe('encodeWav16', () => {
  it('produces a valid stereo 16-bit PCM RIFF/WAVE header and sample payload', () => {
    const left = new Float32Array([0, 0.5, -0.5, 1.2, -1.2]);
    const right = new Float32Array([0, -0.5, 0.5, 1.0, -1.0]);
    const buf = encodeWav16([left, right], 44100);
    const view = new DataView(buf);

    const ascii = (start: number, len: number) =>
      String.fromCharCode(...new Uint8Array(buf, start, len));

    expect(ascii(0, 4)).toBe('RIFF');
    expect(ascii(8, 4)).toBe('WAVE');
    expect(ascii(12, 4)).toBe('fmt ');
    expect(ascii(36, 4)).toBe('data');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(2); // Stereo
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint16(34, true)).toBe(16); // 16-bit
    expect(buf.byteLength).toBe(44 + 5 * 2 * 2);

    // Verify clamping of +1.2 / -1.2 to signed 16-bit bounds
    expect(view.getInt16(44 + 3 * 4, true)).toBe(32767);
    expect(view.getInt16(44 + 4 * 4, true)).toBe(-32768);
  });
});
