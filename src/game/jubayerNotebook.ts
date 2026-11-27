export interface JubayerNotebookPose {
  liftY: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
  flipAngle: number;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Computes the subtle movement and page-flip animation for Jubayer's procedural
 * notebook while the player is holding 'writing' and peeking over at his work.
 */
export function computeJubayerNotebookPose(
  blend: number,
  writeTime: number
): JubayerNotebookPose {
  const b = Math.max(0, Math.min(1, blend));
  if (b <= 0.0001) {
    return {
      liftY: 0,
      tiltX: 0,
      tiltY: 0,
      tiltZ: 0,
      flipAngle: 0,
    };
  }

  // Subtle shift/lean toward the player so the notebook visually responds to peeking
  const flutter = Math.sin(writeTime * 8.5);
  const liftY = (0.014 + Math.sin(writeTime * 4.6) * 0.0035) * b;
  const tiltX = (0.028 + Math.cos(writeTime * 3.8) * 0.012) * b;
  const tiltY = (-0.07 + Math.sin(writeTime * 2.9) * 0.022) * b;
  const tiltZ = (-0.042 + flutter * 0.01) * b;

  // Continuous 2.1s page-flip cycle: flips open across the spine, pauses briefly, then turns back
  const cycle = ((writeTime % 2.1) + 2.1) % 2.1 / 2.1;
  let flipArc = 0;
  if (cycle < 0.42) {
    flipArc = smoothstep01((cycle - 0.04) / 0.38);
  } else if (cycle < 0.56) {
    flipArc = 1;
  } else if (cycle < 0.92) {
    flipArc = 1 - smoothstep01((cycle - 0.56) / 0.36);
  } else {
    flipArc = 0;
  }

  const pageFlutter = (0.05 + Math.max(0, Math.sin(writeTime * 11.0)) * 0.055) * (1 - flipArc * 0.65);
  const flipAngle = (flipArc * 2.38 + pageFlutter) * b;

  return {
    liftY,
    tiltX,
    tiltY,
    tiltZ,
    flipAngle,
  };
}

export const JUBAYER_PAGE_FLIP_CYCLE = 2.1;

/**
 * Schedules occasional page-flips on Jubayer's notebook so he periodically
 * turns pages while writing, plus subtle lean when the player peeks.
 */
export class JubayerPageFlipController {
  public flipping = false;
  public elapsed = 0;
  private cooldown = 4.2;

  public reset(rng: () => number = Math.random): void {
    this.flipping = false;
    this.elapsed = 0;
    this.cooldown = 3.4 + rng() * 2.8;
  }

  public step(
    rawDt: number,
    canFlip: boolean,
    peekBlend: number,
    rng: () => number = Math.random
  ): { justStartedFlip: boolean; pose: JubayerNotebookPose } {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    let justStartedFlip = false;

    if (canFlip && dt > 0) {
      if (this.flipping) {
        this.elapsed += dt;
        if (this.elapsed >= JUBAYER_PAGE_FLIP_CYCLE) {
          this.flipping = false;
          this.elapsed = 0;
          this.cooldown = 4.6 + rng() * 4.4;
        }
      } else {
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
          this.flipping = true;
          this.elapsed = 0;
          justStartedFlip = true;
        }
      }
    }

    if (this.flipping) {
      const edgeBlend = Math.min(
        1,
        this.elapsed / 0.18,
        (JUBAYER_PAGE_FLIP_CYCLE - this.elapsed) / 0.18
      );
      const activeBlend = Math.max(peekBlend * 0.35, Math.max(0, edgeBlend));
      return {
        justStartedFlip,
        pose: computeJubayerNotebookPose(activeBlend, this.elapsed),
      };
    }

    const subtlePeek = Math.max(0, Math.min(1, peekBlend)) * 0.32;
    return {
      justStartedFlip,
      pose: {
        liftY: 0.008 * subtlePeek,
        tiltX: 0.018 * subtlePeek,
        tiltY: -0.05 * subtlePeek,
        tiltZ: -0.025 * subtlePeek,
        flipAngle: 0,
      },
    };
  }
}
