import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { NormalizedPoint } from '../types/studio';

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
      // Fallback cleanly to CPU delegate if WebGL GPU delegate is unavailable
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
    // Mirror handedness label because webcam view is mirrored like a real mirror
    const handedness: 'Left' | 'Right' = rawLabel === 'Left' ? 'Right' : 'Left';
    return {
      landmarks: lmList.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
      handedness,
    };
  });
}

/**
 * Draws the mirrored hand tracking skeleton and fingertip cursor onto the HUD overlay canvas.
 */
export function drawHandSkeleton(
  ctx: CanvasRenderingContext2D,
  hands: DetectedHandFrame[],
  width: number,
  height: number,
  activePinchHands: Set<number>
): void {
  ctx.clearRect(0, 0, width, height);
  if (!hands.length) return;

  hands.forEach((hand, idx) => {
    const pinching = activePinchHands.has(idx);
    const strokeColor = pinching ? '#f07427' : '#25c47f';

    ctx.lineWidth = 2;
    ctx.strokeStyle = strokeColor;
    ctx.beginPath();
    for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
      const a = hand.landmarks[startIdx];
      const b = hand.landmarks[endIdx];
      if (!a || !b) continue;
      ctx.moveTo((1 - a.x) * width, a.y * height);
      ctx.lineTo((1 - b.x) * width, b.y * height);
    }
    ctx.stroke();

    // Draw joints
    hand.landmarks.forEach((pt, lmIdx) => {
      const x = (1 - pt.x) * width;
      const y = pt.y * height;
      const isTip = lmIdx === 4 || lmIdx === 8;
      ctx.beginPath();
      ctx.arc(x, y, isTip ? 5 : 2.5, 0, Math.PI * 2);
      ctx.fillStyle = isTip ? '#f3f1ec' : strokeColor;
      ctx.fill();
    });
  });
}
