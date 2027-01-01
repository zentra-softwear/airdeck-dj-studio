import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedPoint, PinchRipple } from '../types/studio';

const WASM_CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
  // Palm web geometry for crisp AR skeletal visual matching reference mockup
  [1, 5], [5, 17], [0, 9], [0, 13],
];

export interface DetectedHandFrame {
  landmarks: NormalizedPoint[];
  handedness: 'Left' | 'Right';
}

let landmarkerInstance: HandLandmarker | null = null;
let landmarkerPromise: Promise<HandLandmarker> | null = null;

export async function getHandLandmarker(): Promise<HandLandmarker> {
  if (landmarkerInstance) return landmarkerInstance;
  if (landmarkerPromise) return landmarkerPromise;

  landmarkerPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
    try {
      landmarkerInstance = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    } catch {
      landmarkerInstance = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    }
    return landmarkerInstance;
  })();

  return landmarkerPromise;
}

export function detectHandsOnVideo(
  landmarker: HandLandmarker,
  video: HTMLVideoElement,
  timestampMs: number
): DetectedHandFrame[] {
  if (video.readyState < 2 || video.videoWidth === 0) return [];
  const result = landmarker.detectForVideo(video, timestampMs);
  if (!result.landmarks?.length) return [];

  return result.landmarks.map((lmList, idx) => {
    const rawLabel = result.handedness?.[idx]?.[0]?.categoryName ?? 'Right';
    const handedness: 'Left' | 'Right' = rawLabel === 'Left' ? 'Right' : 'Left';
    return {
      landmarks: lmList.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
      handedness,
    };
  });
}

/**
 * Draws full-screen AR glowing cyan hand skeletons, active pinch targets,
 * and expanding concentric ripple rings directly over the live camera canvas.
 */
export function drawArHandOverlay(
  ctx: CanvasRenderingContext2D,
  hands: DetectedHandFrame[],
  width: number,
  height: number,
  activePinchHands: Set<number>,
  ripples: PinchRipple[],
  nowMs: number,
  accentColor = '#5ceeff'
): void {
  ctx.clearRect(0, 0, width, height);

  // 1. Expanding concentric ripple rings (from pinches or clicks)
  for (const ripple of ripples) {
    const age = nowMs - ripple.startedAt;
    const duration = 680;
    if (age < 0 || age > duration) continue;
    const progress = age / duration;
    const cx = ripple.x * width;
    const cy = ripple.y * height;

    for (let ring = 0; ring < 3; ring++) {
      const ringProgress = Math.max(0, progress - ring * 0.14);
      if (ringProgress <= 0) continue;
      const radius = 16 + ringProgress * 92;
      const alpha = Math.max(0, (1 - ringProgress) * 0.72);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = ripple.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = ring === 0 ? 3 : 2;
      ctx.shadowColor = ripple.color;
      ctx.shadowBlur = 14;
      ctx.stroke();
      ctx.restore();
    }
  }

  if (!hands.length) return;

  // 2. Luminous cyan AR hand skeletons
  hands.forEach((hand, idx) => {
    const pinching = activePinchHands.has(idx);
    const stroke = pinching ? accentColor : '#67e8f9';

    ctx.save();
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = stroke;
    ctx.globalAlpha = 0.85;
    ctx.shadowColor = stroke;
    ctx.shadowBlur = pinching ? 14 : 8;

    ctx.beginPath();
    for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
      const a = hand.landmarks[startIdx];
      const b = hand.landmarks[endIdx];
      if (!a || !b) continue;
      ctx.moveTo((1 - a.x) * width, a.y * height);
      ctx.lineTo((1 - b.x) * width, b.y * height);
    }
    ctx.stroke();

    // Glowing joint dots
    hand.landmarks.forEach((pt, lmIdx) => {
      const x = (1 - pt.x) * width;
      const y = pt.y * height;
      const isTip = lmIdx === 4 || lmIdx === 8 || lmIdx === 12 || lmIdx === 16 || lmIdx === 20;
      ctx.beginPath();
      ctx.arc(x, y, isTip ? 4.8 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#e0fbff' : stroke;
      ctx.fill();
    });

    // Active concentric pinch aura around thumb+index midpoint
    if (pinching) {
      const thumb = hand.landmarks[4];
      const index = hand.landmarks[8];
      if (thumb && index) {
        const px = (1 - (thumb.x + index.x) * 0.5) * width;
        const py = ((thumb.y + index.y) * 0.5) * height;
        for (const r of [16, 30, 44]) {
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.strokeStyle = accentColor;
          ctx.globalAlpha = r === 16 ? 0.9 : r === 30 ? 0.5 : 0.25;
          ctx.lineWidth = r === 16 ? 2.5 : 1.6;
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  });
}
