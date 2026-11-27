export const SWEAT_NOISE_THRESHOLD = 50;
export const SWEAT_TRIGGER_SECONDS = 3.0;
export const MAX_SWEAT_DROPLETS = 24;

export function updateHighNoiseDuration(
  prevDuration: number,
  noise: number,
  dt: number,
  isPlaying: boolean
): number {
  if (!isPlaying) return prevDuration;
  if (noise >= SWEAT_NOISE_THRESHOLD) {
    return prevDuration + dt;
  }
  return Math.max(0, prevDuration - dt * 0.25);
}

export function getSweatIntensity(highNoiseDuration: number): number {
  if (highNoiseDuration <= SWEAT_TRIGGER_SECONDS) return 0;
  return Math.min(1, 0.18 + (highNoiseDuration - SWEAT_TRIGGER_SECONDS) / 3.5);
}

export interface SweatDroplet {
  nx: number;
  ny: number;
  radius: number;
  vy: number;
  life: number;
  maxLife: number;
  wobblePhase: number;
}

export class SweatDropletSystem {
  public readonly droplets: SweatDroplet[] = [];
  private spawnAccum = 0;

  public reset(): void {
    this.droplets.length = 0;
    this.spawnAccum = 0;
  }

  private spawnDroplet(rng: () => number): void {
    // Place droplet strictly along the outer UI borders (left, right, top, bottom)
    const edgeRoll = rng();
    let nx = 0.02;
    let ny = 0.2;
    let vy = 0.018 + rng() * 0.024;
    if (edgeRoll < 0.36) {
      // Left border
      nx = 0.008 + rng() * 0.042;
      ny = 0.06 + rng() * 0.84;
    } else if (edgeRoll < 0.72) {
      // Right border
      nx = 0.95 + rng() * 0.042;
      ny = 0.06 + rng() * 0.84;
    } else if (edgeRoll < 0.88) {
      // Top border
      nx = 0.04 + rng() * 0.92;
      ny = 0.006 + rng() * 0.032;
      vy = 0.005 + rng() * 0.005;
    } else {
      // Bottom border
      nx = 0.04 + rng() * 0.92;
      ny = 0.925 + rng() * 0.05;
      vy = 0.005 + rng() * 0.005;
    }

    const maxLife = 1.6 + rng() * 1.4;
    this.droplets.push({
      nx,
      ny,
      radius: 4.5 + rng() * 4.5,
      vy, // slow trickle down border
      life: maxLife,
      maxLife,
      wobblePhase: rng() * Math.PI * 2,
    });
  }

  public step(
    rawDt: number,
    highNoiseDuration: number,
    isPlaying: boolean,
    rng: () => number = Math.random
  ): number {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    if (!isPlaying) {
      return this.droplets.length;
    }

    const intensity = getSweatIntensity(highNoiseDuration);
    const targetCount =
      intensity > 0
        ? Math.max(3, Math.round(intensity * MAX_SWEAT_DROPLETS))
        : 0;

    if (targetCount > 0 && this.droplets.length < targetCount) {
      const spawnInterval = Math.max(0.06, 0.28 - intensity * 0.2);
      this.spawnAccum += dt;
      while (
        this.spawnAccum >= spawnInterval &&
        this.droplets.length < targetCount
      ) {
        this.spawnAccum -= spawnInterval;
        this.spawnDroplet(rng);
      }
    } else {
      this.spawnAccum = 0.12;
    }

    const decayRate = intensity > 0 ? 1.0 : 2.6;
    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.life -= dt * decayRate;
      if (d.life <= 0) {
        this.droplets.splice(i, 1);
        continue;
      }
      d.ny = Math.min(0.985, d.ny + d.vy * dt);
      d.wobblePhase += dt * 3.5;
    }

    return this.droplets.length;
  }
}

export function renderSweatOverlay(
  canvas: HTMLCanvasElement,
  system: SweatDropletSystem,
  intensity: number
): void {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width || window.innerWidth));
  const h = Math.max(1, Math.floor(rect.height || window.innerHeight));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);

  if (system.droplets.length === 0 && intensity <= 0) return;

  // Subtle icy-blue perimeter glow when sweat is active
  if (intensity > 0) {
    const borderAlpha = 0.08 * intensity;
    const edgePx = 28;
    const topGrad = ctx.createLinearGradient(0, 0, 0, edgePx);
    topGrad.addColorStop(0, `rgba(56, 189, 248, ${borderAlpha.toFixed(3)})`);
    topGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, edgePx);

    const botGrad = ctx.createLinearGradient(0, h, 0, h - edgePx);
    botGrad.addColorStop(0, `rgba(56, 189, 248, ${borderAlpha.toFixed(3)})`);
    botGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, h - edgePx, w, edgePx);

    const leftGrad = ctx.createLinearGradient(0, 0, edgePx, 0);
    leftGrad.addColorStop(0, `rgba(56, 189, 248, ${borderAlpha.toFixed(3)})`);
    leftGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, edgePx, h);

    const rightGrad = ctx.createLinearGradient(w, 0, w - edgePx, 0);
    rightGrad.addColorStop(0, `rgba(56, 189, 248, ${borderAlpha.toFixed(3)})`);
    rightGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(w - edgePx, 0, edgePx, h);
  }

  for (let i = 0; i < system.droplets.length; i++) {
    const d = system.droplets[i];
    const progress = 1 - d.life / d.maxLife;
    const fadeIn = Math.min(1, progress * 5);
    const fadeOut = Math.min(1, (d.life / d.maxLife) * 3);
    const alpha = 0.72 * fadeIn * fadeOut;
    if (alpha <= 0.02) continue;

    const x = d.nx * w + Math.sin(d.wobblePhase) * 1.2;
    const y = d.ny * h;
    const r = d.radius * (0.7 + 0.3 * fadeIn);

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    // Teardrop silhouette
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.55);
    ctx.bezierCurveTo(r * 0.9, -r * 0.35, r, r * 0.55, 0, r);
    ctx.bezierCurveTo(-r, r * 0.55, -r * 0.9, -r * 0.35, 0, -r * 1.55);
    ctx.closePath();

    const dropGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.2, r * 0.1, 0, r * 0.2, r * 1.3);
    dropGrad.addColorStop(0, 'rgba(186, 230, 253, 0.92)');
    dropGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.78)');
    dropGrad.addColorStop(1, 'rgba(2, 132, 199, 0.85)');
    ctx.fillStyle = dropGrad;
    ctx.fill();

    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.stroke();

    // Specular highlight dot
    ctx.beginPath();
    ctx.arc(-r * 0.24, r * 0.1, Math.max(1, r * 0.22), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fill();

    ctx.restore();
  }
}
