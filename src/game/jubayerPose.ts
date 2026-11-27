export interface JubayerWritingPose {
  armRotX: number;
  armRotY: number;
  armRotZ: number;
  penRoll: number;
  headRotX: number;
  headRotY: number;
  torsoRotX: number;
}

/**
 * Pure kinematic pose for Jubayer sitting at the adjacent desk and writing
 * continuously on top of his open exam notebook.
 */
export function computeJubayerWritingPose(timeSeconds: number): JubayerWritingPose {
  const t = Number.isFinite(timeSeconds) ? Math.max(0, timeSeconds) : 0;

  // Periodic slight pen lift every ~2.4s as Jubayer moves to a new line (+rotX lifts -Z up)
  const lineLift = Math.pow(Math.max(0, Math.sin(t * 2.6)), 6) * 0.075;

  // Crisp scribbling sweep above the open page (positive rotX keeps hand above desk y=0.795)
  const armRotX = 0.03 + Math.sin(t * 12.0) * 0.05 + Math.sin(t * 4.2) * 0.025 + lineLift;
  const armRotY = Math.cos(t * 8.6) * 0.16;
  const armRotZ = -0.06 + Math.cos(t * 12.0) * 0.08;

  // Subtle pen wrist roll + focused head/torso motion as he writes nonstop
  const penRoll = -0.22 + Math.sin(t * 14.0) * 0.16;
  const headRotX = 0.32 + Math.sin(t * 3.1) * 0.045;
  const headRotY = -0.26 + Math.sin(t * 1.7) * 0.05;
  const torsoRotX = -0.14 + Math.sin(t * 2.2) * 0.025;

  return {
    armRotX,
    armRotY,
    armRotZ,
    penRoll,
    headRotX,
    headRotY,
    torsoRotX,
  };
}
