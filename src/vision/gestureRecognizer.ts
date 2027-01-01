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
  lastLoopToggleTime: number;
  trail: TrailSample[];
  prevY: number;
  prevT: number;
  strikeArmed: boolean;
  fingerHoldCount: number;
  fingerHoldStartMs: number;
  lastModeSwitchTime: number;
}

export interface GestureRecognizerConfig {
  swipeDistanceThreshold: number;
  swipeVelocityThreshold: number;
  swipeCooldownMs: number;
  airStrikeVelocityThreshold: number;
  hitCooldownMs: number;
  loopToggleCooldownMs: number;
  pinchEnterRatio: number;
  pinchExitRatio: number;
  fingerModeHoldMs: number;
}

const DEFAULT_CONFIG: GestureRecognizerConfig = {
  swipeDistanceThreshold: 0.24,
  swipeVelocityThreshold: 0.92,
  swipeCooldownMs: 780,
  airStrikeVelocityThreshold: 1.45,
  hitCooldownMs: 165,
  loopToggleCooldownMs: 750,
  pinchEnterRatio: 0.42,
  pinchExitRatio: 0.54,
  fingerModeHoldMs: 620,
};

function dist2D(a: NormalizedPoint, b: NormalizedPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Maps a mirrored normalized hand cursor (x in 0..1, y in 0..1) onto the AR stage:
 *  -1 -> Center circular LOOP dial
 *   0 -> Top-Left quadrant (KICK / Bass 1 / Melody 1 / LPF)
 *   1 -> Top-Right quadrant (SNARE / Bass 2 / Melody 2 / HPF)
 *   2 -> Bottom-Left quadrant (HI-HAT / Bass 3 / Melody 3 / DELAY)
 *   3 -> Bottom-Right quadrant (CLAP / Bass 4 / Melody 4 / REVERB)
 */
export function mapCursorToPadIndex(x: number, y: number): number | null {
  if (x < 0.03 || x > 0.97 || y < 0.06 || y > 0.94) return null;

  // Center LOOP ring (scaled slightly on X for typical 16:9 aspect ratio)
  const dxCenter = (x - 0.5) * 1.45;
  const dyCenter = y - 0.5;
  if (Math.hypot(dxCenter, dyCenter) < 0.165) {
    return -1;
  }

  const col = x < 0.5 ? 0 : 1;
  const row = y < 0.5 ? 0 : 1;
  return row * 2 + col;
}

/**
 * Counts how many non-thumb fingers (index, middle, ring, pinky) are extended.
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

const FINGER_TO_MODE: Record<number, DeckId> = {
  1: 'beats',
  2: 'bass',
  3: 'melody',
  4: 'fx',
};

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

  public processHands(
    hands: Array<{ landmarks: NormalizedPoint[]; handedness: 'Left' | 'Right' }>,
    timestampMs: number,
    activeDeck: DeckId,
    options?: {
      enableAirStrike?: boolean;
      enableSwipe?: boolean;
      enableFingerModes?: boolean;
      enableFxControl?: boolean;
    }
  ): { cursors: HandCursorState[]; events: GestureEvent[] } {
    const enableAirStrike = options?.enableAirStrike ?? true;
    const enableSwipe = options?.enableSwipe ?? true;
    const enableFingerModes = options?.enableFingerModes ?? true;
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
          lastHitTime: -Infinity,
          lastLoopToggleTime: -Infinity,
          trail: [],
          prevY: (lm[8].y + lm[4].y) * 0.5,
          prevT: timestampMs,
          strikeArmed: true,
          fingerHoldCount: 0,
          fingerHoldStartMs: timestampMs,
          lastModeSwitchTime: -Infinity,
        };
        this.memory.set(handIndex, mem);
      }

      const indexTip = lm[8];
      const thumbTip = lm[4];
      const palmCenter = lm[9];
      const wrist = lm[0];

      // Exact pinch center (matches concentric ripple centered on thumb+index pinch)
      const cursorX = 1 - (indexTip.x + thumbTip.x) * 0.5;
      const cursorY = (indexTip.y + thumbTip.y) * 0.5;
      const palmX = 1 - palmCenter.x;
      const palmY = palmCenter.y;

      const palmScale = Math.max(0.05, dist2D(wrist, palmCenter));
      const pinchRatio = dist2D(thumbTip, indexTip) / palmScale;

      const isPinching = mem.wasPinching
        ? pinchRatio < this.config.pinchExitRatio
        : pinchRatio < this.config.pinchEnterRatio;

      const extendedFingers = countExtendedFingers(lm);
      const isOpenPalm = extendedFingers >= 4 && !isPinching;
      const isFist = extendedFingers === 0 && !isPinching;

      // Sliding 240ms trail for horizontal open-palm swipe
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
          mem.trail = [];
        }
      }

      const hoveredPadIndex = mapCursorToPadIndex(cursorX, cursorY);

      // Pinch rising edge: trigger quadrant pad OR toggle center LOOP ring
      const pinchJustTriggered = isPinching && !mem.wasPinching;
      if (hoveredPadIndex === -1) {
        if (
          pinchJustTriggered &&
          timestampMs - mem.lastLoopToggleTime >= this.config.loopToggleCooldownMs
        ) {
          events.push({
            type: 'loop-toggle',
            x: cursorX,
            y: cursorY,
            timestamp: timestampMs,
          });
          mem.lastLoopToggleTime = timestampMs;
        }
      } else if (hoveredPadIndex !== null && hoveredPadIndex >= 0) {
        const cooldownElapsed = timestampMs - mem.lastHitTime >= this.config.hitCooldownMs;

        if (pinchJustTriggered && cooldownElapsed) {
          events.push({
            type: 'pad-hit',
            padIndex: hoveredPadIndex,
            velocity: 0.94,
            x: cursorX,
            y: cursorY,
            timestamp: timestampMs,
          });
          mem.lastHitTime = timestampMs;
        } else if (
          enableAirStrike &&
          activeDeck !== 'fx' &&
          !isOpenPalm &&
          cooldownElapsed
        ) {
          if (downwardVelocity > this.config.airStrikeVelocityThreshold && mem.strikeArmed) {
            const vel = Math.max(0.5, Math.min(1.0, downwardVelocity / 2.8));
            events.push({
              type: 'pad-hit',
              padIndex: hoveredPadIndex,
              velocity: vel,
              x: cursorX,
              y: cursorY,
              timestamp: timestampMs,
            });
            mem.lastHitTime = timestampMs;
            mem.strikeArmed = false;
          } else if (downwardVelocity < 0.25) {
            mem.strikeArmed = true;
          }
        }
      }

      // Continuous DJ FX sweep in FX mode while pinching or hovering steadily
      if (
        enableFxControl &&
        activeDeck === 'fx' &&
        (isPinching || isOpenPalm) &&
        Math.abs(horizontalVelocity) < 0.85
      ) {
        events.push({
          type: 'fx-update',
          fxX: Math.max(0, Math.min(1, cursorX)),
          fxY: Math.max(0, Math.min(1, 1 - cursorY)),
          timestamp: timestampMs,
        });
      }

      // Finger-count mode switching (hold 1/2/3/4 fingers clearly in upper-center or lower zone, not pinching)
      const isSteady = Math.abs(horizontalVelocity) < 0.45 && Math.abs(downwardVelocity) < 0.5;
      if (
        enableFingerModes &&
        !isPinching &&
        isSteady &&
        extendedFingers >= 1 &&
        extendedFingers <= 4 &&
        palmY > 0.58 // Hold fingers up in lower/bottom dock zone to switch modes cleanly without misfires
      ) {
        if (mem.fingerHoldCount === extendedFingers) {
          if (
            timestampMs - mem.fingerHoldStartMs >= this.config.fingerModeHoldMs &&
            timestampMs - mem.lastModeSwitchTime >= 1100
          ) {
            const targetMode = FINGER_TO_MODE[extendedFingers];
            if (targetMode && targetMode !== activeDeck) {
              events.push({
                type: 'mode-select',
                mode: targetMode,
                timestamp: timestampMs,
              });
              mem.lastModeSwitchTime = timestampMs;
            }
          }
        } else {
          mem.fingerHoldCount = extendedFingers;
          mem.fingerHoldStartMs = timestampMs;
        }
      } else {
        mem.fingerHoldCount = 0;
        mem.fingerHoldStartMs = timestampMs;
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
        extendedFingers,
        downwardVelocity,
        horizontalVelocity,
        hoveredPadIndex,
      });
    });

    for (const key of this.memory.keys()) {
      if (key >= hands.length) this.memory.delete(key);
    }

    return { cursors, events };
  }
}
