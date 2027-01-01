import { describe, expect, it } from 'vitest';
import type { NormalizedPoint } from '../../types/studio';
import { GestureRecognizer, mapCursorToPadIndex } from '../gestureRecognizer';

function makeHandLandmarks(options: {
  x: number;
  y: number;
  openPalm?: boolean;
  pinching?: boolean;
  extendedCount?: number;
}): NormalizedPoint[] {
  const { x, y, openPalm = true, pinching = false, extendedCount } = options;
  const pts: NormalizedPoint[] = Array.from({ length: 21 }, () => ({ x, y, z: 0 }));

  pts[0] = { x, y: y + 0.16, z: 0 };
  pts[9] = { x, y, z: 0 };

  const fingers = extendedCount ?? (openPalm ? 4 : 0);
  const spreadFor = (idx: number) => (idx < fingers ? 0.13 : 0.01);

  pts[6] = { x: x - 0.03, y: y - 0.04, z: 0 };
  pts[8] = { x: x - 0.03, y: y - 0.04 - spreadFor(0), z: 0 };

  pts[10] = { x, y: y - 0.05, z: 0 };
  pts[12] = { x, y: y - 0.05 - spreadFor(1), z: 0 };

  pts[14] = { x: x + 0.03, y: y - 0.04, z: 0 };
  pts[16] = { x: x + 0.03, y: y - 0.04 - spreadFor(2), z: 0 };

  pts[18] = { x: x + 0.06, y: y - 0.02, z: 0 };
  pts[20] = { x: x + 0.06, y: y - 0.02 - spreadFor(3), z: 0 };

  pts[4] = pinching
    ? { x: pts[8].x + 0.01, y: pts[8].y + 0.01, z: 0 }
    : { x: x - 0.12, y: y + 0.02, z: 0 };

  return pts;
}

describe('GestureRecognizer (AR 4-Quadrant + Center LOOP)', () => {
  it('maps mirrored cursor cleanly to 4 corner quadrants and center LOOP ring', () => {
    expect(mapCursorToPadIndex(0.2, 0.25)).toBe(0); // Top-Left (KICK)
    expect(mapCursorToPadIndex(0.8, 0.25)).toBe(1); // Top-Right (SNARE)
    expect(mapCursorToPadIndex(0.2, 0.78)).toBe(2); // Bottom-Left (HI-HAT)
    expect(mapCursorToPadIndex(0.8, 0.78)).toBe(3); // Bottom-Right (CLAP)
    expect(mapCursorToPadIndex(0.5, 0.5)).toBe(-1); // Center LOOP dial
    expect(mapCursorToPadIndex(0.01, 0.02)).toBeNull();
  });

  it('detects open-palm horizontal swipe gestures with cooldown protection', () => {
    const recognizer = new GestureRecognizer();

    const frames = [
      { x: 0.76, t: 0 },
      { x: 0.62, t: 60 },
      { x: 0.47, t: 120 },
      { x: 0.32, t: 170 },
    ];

    const emitted: string[] = [];
    for (const f of frames) {
      const lm = makeHandLandmarks({ x: f.x, y: 0.45, openPalm: true, pinching: false });
      const { events } = recognizer.processHands(
        [{ landmarks: lm, handedness: 'Right' }],
        f.t,
        'beats'
      );
      events.forEach((e) => emitted.push(e.type));
    }

    expect(emitted).toContain('swipe-right');
    const afterCooldown = recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.08, y: 0.45, openPalm: true }), handedness: 'Right' }],
      230,
      'beats'
    );
    expect(afterCooldown.events.some((e) => e.type.startsWith('swipe'))).toBe(false);
  });

  it('triggers pad-hit on quadrant pinch and loop-toggle on center LOOP pinch', () => {
    const recognizer = new GestureRecognizer();

    // Top-right SNARE quadrant: mirrored x ~ 0.8 -> raw x ~ 0.2
    recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.2, y: 0.3, openPalm: true, pinching: false }), handedness: 'Right' }],
      100,
      'beats'
    );
    const hitRes = recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.2, y: 0.3, openPalm: false, pinching: true }), handedness: 'Right' }],
      200,
      'beats'
    );
    expect(hitRes.events.find((e) => e.type === 'pad-hit')?.padIndex).toBe(1);

    // Release and pinch inside center LOOP ring (x=0.5, y=0.55 -> index/thumb around 0.5)
    recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.5, y: 0.55, openPalm: true, pinching: false }), handedness: 'Right' }],
      350,
      'beats'
    );
    const loopRes = recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.5, y: 0.55, openPalm: false, pinching: true }), handedness: 'Right' }],
      450,
      'beats'
    );
    expect(loopRes.events.some((e) => e.type === 'loop-toggle')).toBe(true);
  });

  it('switches AR mode when holding 2 fingers steadily in the lower dock zone', () => {
    const recognizer = new GestureRecognizer({ fingerModeHoldMs: 300 });
    const lm = makeHandLandmarks({ x: 0.5, y: 0.72, extendedCount: 2, pinching: false });

    recognizer.processHands([{ landmarks: lm, handedness: 'Right' }], 0, 'beats');
    const res = recognizer.processHands([{ landmarks: lm, handedness: 'Right' }], 360, 'beats');

    const modeEvt = res.events.find((e) => e.type === 'mode-select');
    expect(modeEvt?.mode).toBe('bass');
  });
});
