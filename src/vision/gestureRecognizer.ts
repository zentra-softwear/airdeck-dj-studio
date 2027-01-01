import type {
  DeckId,
  GestureEvent,
  HandCursorState,
  NormalizedPoint,
} from '../types/studio';

interface TrailSample {
  x: number;
  y: number;
  t: number;
}

interface PerHandMemory {
  wasPinching: boolean;
  lastHitTime: number;
  lastSwipeTime: number;
  trail: TrailSample[];
  prevY: number;
  prevT: number;
  strikeArmed: boolean;
}

export interface GestureRecognizerConfig {
  swipeDistanceThreshold: number;
  swipeVelocityThreshold: number;
  swipeCooldownMs: number;
  airStrikeVelocityThreshold: number;
  hitCooldownMs: number;
  pinchEnterRatio: number;
  pinchExitRatio: number;
}

const DEFAULT_CONFIG: GestureRecognizerConfig = {
  swipeDistanceThreshold: 0.23,
  swipeVelocityThreshold: 0.9,
  swipeCooldownMs: 750,
  airStrikeVelocityThreshold: 1.35,
  hitCooldownMs: 170,
  pinchEnterRatio: 0.36,
  pinchExitRatio: 0.48,
};

function dist2D(a: NormalizedPoint, b: NormalizedPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Maps a mirrored normalized hand cursor (x in 0..1, y in 0..1) onto our 4x2 (8-pad) hardware grid.
 * Uses a comfortable active zone inside the camera frame so edges are easy to reach.
 */
export function mapCursorToPadIndex(x: number, y: number): number | null {
  if (x < 0.06 || x > 0.94 || y < 0.12 || y > 0.94) return null;
  const normX = (x - 0.06) / 0.88;
  const normY = (y - 0.12) / 0.82;
  const col = Math.min(3, Math.max(0, Math.floor(normX * 4)));
  const row = Math.min(1, Math.max(0, Math.floor(normY * 2)));
  return row * 4 + col;
}

/**
 * Counts how many non-thumb fingers are extended by comparing fingertip-to-wrist
 * distance against PIP-joint-to-wrist distance.
 */
export function countExtendedFingers(landmarks: NormalizedPoint[]): number {
  if (landmarks.length < 21) return 0;
  const wrist = landmarks[0];
  const pairs: [number, number][] = [
    [8, 6],   // Index
    [12, 10], // Middle
    [16, 14], // Ring
    [20, 18], // Pinky
  ];

  let count = 0;
  for (const [tipIdx, pipIdx] of pairs) {
    const tipDist = dist2D(landmarks[tipIdx], wrist);
    const pipDist = dist2D(landmarks[pipIdx], wrist);
    if (tipDist > pipDist * 1.12) count++;
  }
  return count;
}

/**
 * Stateful, pure-math hand gesture recognizer translating MediaPipe 21-point landmarks
 * into tactile DJ interactions:
 *  - Open-palm horizontal swipe -> swipe-left / swipe-right between interfaces
 *  - Pinch tap or downward air-drum strike -> velocity-sensitive beat pad trigger
 *  - Open-palm XY tracking on Mixer deck (or Pinch-drag) -> real-time DJ Filter & FX sweep
 */
export class GestureRecognizer {
  private memory = new Map<number, PerHandMemory>();
  private globalSwipeCooldownUntil = 0;
  private config: GestureRecognizerConfig;

  constructor(config?: Partial<GestureRecognizerConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  public reset(): void {
    this.memory.clear();
    this.globalSwipeCooldownUntil = 0;
  }

  public updateConfig(patch: Partial<GestureRecognizerConfig>): void {
    this.config = { ...this.config, ...patch };
  }

  public processHands(
    hands: Array<{ landmarks: NormalizedPoint[]; handedness: 'Left' | 'Right' }>,
    timestampMs: number,
    activeDeck: DeckId,
    options?: { enableAirStrike?: boolean; enableSwipe?: boolean; enableFxControl?: boolean }
  ): { cursors: HandCursorState[]; events: GestureEvent[] } {
    const enableAirStrike = options?.enableAirStrike ?? true;
    const enableSwipe = options?.enableSwipe ?? true;
    const enableFxControl = options?.enableFxControl ?? true;

    const cursors: HandCursorState[] = [];
    const events: GestureEvent[] = [];

    hands.forEach((hand, handIndex) => {
      const lm = hand.landmarks;
      if (lm.length < 21) return;

      let mem = this.memory.get(handIndex);
      if (!mem) {
        mem = {
          wasPinching: false,
          lastHitTime: 0,
          lastSwipeTime: 0,
          trail: [],
          prevY: lm[8].y,
          prevT: timestampMs,
          strikeArmed: true,
        };
        this.memory.set(handIndex, mem);
      }

      // Mirror X so user's right hand moves cursor right on screen
      const indexTip = lm[8];
      const thumbTip = lm[4];
      const palmCenter = lm[9];
      const wrist = lm[0];

      const cursorX = 1 - indexTip.x;
      const cursorY = indexTip.y;
      const palmX = 1 - palmCenter.x;
      const palmY = palmCenter.y;

      const palmScale = Math.max(0.05, dist2D(wrist, palmCenter));
      const pinchRatio = dist2D(thumbTip, indexTip) / palmScale;

      // Hysteresis for reliable pinch triggering
      const isPinching = mem.wasPinching
        ? pinchRatio < this.config.pinchExitRatio
        : pinchRatio < this.config.pinchEnterRatio;

      const extendedFingers = countExtendedFingers(lm);
      const isOpenPalm = extendedFingers >= 4 && !isPinching;
      const isFist = extendedFingers === 0 && !isPinching;

      // Maintain 240ms sliding trail for swipe gesture detection
      mem.trail.push({ x: palmX, y: palmY, t: timestampMs });
      while (mem.trail.length > 1 && timestampMs - mem.trail[0].t > 240) {
        mem.trail.shift();
      }

      const dtSec = Math.max(0.008, (timestampMs - mem.prevT) / 1000);
      const downwardVelocity = (cursorY - mem.prevY) / dtSec;

      let horizontalVelocity = 0;
      if (mem.trail.length >= 2) {
        const oldest = mem.trail[0];
        const spanSec = Math.max(0.04, (timestampMs - oldest.t) / 1000);
        const dx = palmX - oldest.x;
        const dy = Math.abs(palmY - oldest.y);
        horizontalVelocity = dx / spanSec;

        if (
          enableSwipe &&
          isOpenPalm &&
          timestampMs > this.globalSwipeCooldownUntil &&
          Math.abs(dx) >= this.config.swipeDistanceThreshold &&
          Math.abs(horizontalVelocity) >= this.config.swipeVelocityThreshold &&
          dy < 0.18
        ) {
          events.push({
            type: dx > 0 ? 'swipe-right' : 'swipe-left',
            timestamp: timestampMs,
          });
          this.globalSwipeCooldownUntil = timestampMs + this.config.swipeCooldownMs;
          mem.lastSwipeTime = timestampMs;
          mem.trail = [];
        }
      }

      const hoveredPadIndex = mapCursorToPadIndex(cursorX, cursorY);

      // Beat Pads / Sampler Air-Drumming & Pinch Triggering
      const canTriggerPads = activeDeck === 'beats' || activeDeck === 'library';
      if (canTriggerPads && hoveredPadIndex !== null) {
        const pinchJustTriggered = isPinching && !mem.wasPinching;
        const cooldownElapsed = timestampMs - mem.lastHitTime >= this.config.hitCooldownMs;

        if (pinchJustTriggered && cooldownElapsed) {
          events.push({
            type: 'pad-hit',
            padIndex: hoveredPadIndex,
            velocity: 0.92,
            timestamp: timestampMs,
          });
          mem.lastHitTime = timestampMs;
        } else if (enableAirStrike && !isOpenPalm && cooldownElapsed) {
          if (downwardVelocity > this.config.airStrikeVelocityThreshold && mem.strikeArmed) {
            const vel = Math.max(0.45, Math.min(1.0, downwardVelocity / 2.8));
            events.push({
              type: 'pad-hit',
              padIndex: hoveredPadIndex,
              velocity: vel,
              timestamp: timestampMs,
            });
            mem.lastHitTime = timestampMs;
            mem.strikeArmed = false;
          } else if (downwardVelocity < 0.25) {
            mem.strikeArmed = true;
          }
        }
      }

      // Continuous DJ Filter & FX XY control when on Mixer deck with pinching or open palm
      if (enableFxControl && activeDeck === 'mixer' && (isPinching || isOpenPalm) && Math.abs(horizontalVelocity) < 0.8) {
        events.push({
          type: 'fx-update',
          fxX: Math.max(0, Math.min(1, palmX)),
          fxY: Math.max(0, Math.min(1, 1 - palmY)),
          timestamp: timestampMs,
        });
      }

      mem.wasPinching = isPinching;
      mem.prevY = cursorY;
      mem.prevT = timestampMs;

      cursors.push({
        handIndex,
        handedness: hand.handedness,
        x: cursorX,
        y: cursorY,
        isPinching,
        pinchDistance: pinchRatio,
        isOpenPalm,
        isFist,
        downwardVelocity,
        horizontalVelocity,
        hoveredPadIndex,
      });
    });

    // Clean up memory for hands that left the frame
    for (const key of this.memory.keys()) {
      if (key >= hands.length) {
        this.memory.delete(key);
      }
    }

    return { cursors, events };
  }
}
