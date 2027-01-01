import { describe, expect, it } from 'vitest';
import type { NormalizedPoint } from '../../types/studio';
import { GestureRecognizer, mapCursorToPadIndex } from '../gestureRecognizer';

function makeHandLandmarks(options: {
  x: number;
  y: number;
  openPalm?: boolean;
  pinching?: boolean;
}): NormalizedPoint[] {
  const { x, y, openPalm = true, pinching = false } = options;
  const pts: NormalizedPoint[] = Array.from({ length: 21 }, () => ({ x, y, z: 0 }));

  // Wrist at bottom, palm center above wrist
  pts[0] = { x, y: y + 0.16, z: 0 };
  pts[9] = { x, y, z: 0 };

  // Finger PIP joints and fingertips
  const spread = openPalm ? 0.13 : 0.01;
  pts[6] = { x: x - 0.03, y: y - 0.04, z: 0 };
  pts[8] = { x: x - 0.03, y: y - 0.04 - spread, z: 0 };

  pts[10] = { x, y: y - 0.05, z: 0 };
  pts[12] = { x, y: y - 0.05 - spread, z: 0 };

  pts[14] = { x: x + 0.03, y: y - 0.04, z: 0 };
  pts[16] = { x: x + 0.03, y: y - 0.04 - spread, z: 0 };

  pts[18] = { x: x + 0.06, y: y - 0.02, z: 0 };
  pts[20] = { x: x + 0.06, y: y - 0.02 - spread, z: 0 };

  // Thumb tip: either right next to index tip (pinch) or far away
  pts[4] = pinching
    ? { x: pts[8].x + 0.01, y: pts[8].y + 0.01, z: 0 }
    : { x: x - 0.12, y: y + 0.02, z: 0 };

  return pts;
}

describe('GestureRecognizer', () => {
  it('maps mirrored hand cursor coordinates cleanly onto 4x2 pad grid', () => {
    expect(mapCursorToPadIndex(0.15, 0.25)).toBe(0);
    expect(mapCursorToPadIndex(0.85, 0.25)).toBe(3);
    expect(mapCursorToPadIndex(0.15, 0.75)).toBe(4);
    expect(mapCursorToPadIndex(0.85, 0.75)).toBe(7);
    expect(mapCursorToPadIndex(0.01, 0.02)).toBeNull();
  });

  it('detects open-palm horizontal swipe gestures with cooldown protection', () => {
    const recognizer = new GestureRecognizer();

    // Note: raw landmark x is mirrored internally (palmX = 1 - x),
    // so moving raw x from 0.75 -> 0.35 moves mirrored palmX from 0.25 -> 0.65 (swipe-right)
    const frames = [
      { x: 0.75, t: 0 },
      { x: 0.62, t: 60 },
      { x: 0.48, t: 120 },
      { x: 0.35, t: 170 },
    ];

    const emitted: string[] = [];
    for (const f of frames) {
      const lm = makeHandLandmarks({ x: f.x, y: 0.5, openPalm: true, pinching: false });
      const { events } = recognizer.processHands(
        [{ landmarks: lm, handedness: 'Right' }],
        f.t,
        'beats'
      );
      events.forEach((e) => emitted.push(e.type));
    }

    expect(emitted).toContain('swipe-right');
    // Cooldown prevents firing a second swipe immediately
    const afterCooldown = recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.1, y: 0.5, openPalm: true }), handedness: 'Right' }],
      230,
      'beats'
    );
    expect(afterCooldown.events.some((e) => e.type.startsWith('swipe'))).toBe(false);
  });

  it('triggers a velocity pad-hit on pinch rising edge on Beat Deck', () => {
    const recognizer = new GestureRecognizer();

    // Frame 1: hand open hovering over top-left pad (mirrored x ~ 0.18 -> raw x ~ 0.82)
    recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.82, y: 0.35, openPalm: true, pinching: false }), handedness: 'Right' }],
      100,
      'beats'
    );

    // Frame 2: pinch closes
    const res = recognizer.processHands(
      [{ landmarks: makeHandLandmarks({ x: 0.82, y: 0.35, openPalm: false, pinching: true }), handedness: 'Right' }],
      200,
      'beats'
    );

    const hit = res.events.find((e) => e.type === 'pad-hit');
    expect(hit).toBeDefined();
    expect(hit?.padIndex).toBe(0);
  });
});
