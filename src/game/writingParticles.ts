export class WritingParticleSystem {
  public readonly count: number;
  public readonly px: Float32Array;
  public readonly py: Float32Array;
  public readonly pz: Float32Array;
  public readonly vx: Float32Array;
  public readonly vy: Float32Array;
  public readonly vz: Float32Array;
  public readonly life: Float32Array;
  public readonly maxLife: Float32Array;
  public readonly rot: Float32Array;
  private emitAccum = 0;
  private cursor = 0;

  constructor(count = 32) {
    this.count = count;
    this.px = new Float32Array(count);
    this.py = new Float32Array(count);
    this.pz = new Float32Array(count);
    this.vx = new Float32Array(count);
    this.vy = new Float32Array(count);
    this.vz = new Float32Array(count);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.rot = new Float32Array(count);
  }

  public reset(): void {
    this.life.fill(0);
    this.maxLife.fill(0);
    this.emitAccum = 0;
  }

  public getActiveCount(): number {
    let active = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] > 0) active++;
    }
    return active;
  }

  public getNormalizedScale(index: number): number {
    const l = this.life[index];
    const ml = this.maxLife[index];
    if (l <= 0 || ml <= 0) return 0;
    const t = l / ml;
    // Quick pop-in, smooth fade-out
    return Math.sin(Math.min(1, (1 - t) * 5) * (Math.PI / 2)) * t;
  }

  private spawnOne(
    originX: number,
    originY: number,
    originZ: number,
    rng: () => number
  ): void {
    // Pick next slot (preferring inactive slot first)
    let slot = this.cursor;
    for (let s = 0; s < this.count; s++) {
      const idx = (this.cursor + s) % this.count;
      if (this.life[idx] <= 0) {
        slot = idx;
        break;
      }
    }
    this.cursor = (slot + 1) % this.count;

    // Mix particles right at the pen tip and gently around the khata margin
    const aroundKhata = rng() < 0.35;
    if (aroundKhata) {
      this.px[slot] = -0.04 + (rng() - 0.5) * 0.42;
      this.py[slot] = originY + rng() * 0.015;
      this.pz[slot] = -0.06 + (rng() - 0.5) * 0.48;
      this.vx[slot] = (rng() - 0.5) * 0.14;
      this.vy[slot] = 0.14 + rng() * 0.18;
      this.vz[slot] = (rng() - 0.5) * 0.14;
    } else {
      this.px[slot] = originX + (rng() - 0.5) * 0.06;
      this.py[slot] = originY + rng() * 0.01;
      this.pz[slot] = originZ + (rng() - 0.5) * 0.06;
      this.vx[slot] = (rng() - 0.5) * 0.28;
      this.vy[slot] = 0.22 + rng() * 0.24;
      this.vz[slot] = (rng() - 0.5) * 0.26;
    }

    const duration = 0.28 + rng() * 0.22;
    this.life[slot] = duration;
    this.maxLife[slot] = duration;
    this.rot[slot] = rng() * Math.PI * 2;
  }

  public step(
    rawDt: number,
    isWriting: boolean,
    originX: number,
    originY: number,
    originZ: number,
    rng: () => number = Math.random
  ): number {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    if (isWriting) {
      const emitInterval = 1 / 38;
      this.emitAccum += dt;
      let spawned = 0;
      while (this.emitAccum >= emitInterval && spawned < 3) {
        this.emitAccum -= emitInterval;
        this.spawnOne(originX, originY, originZ, rng);
        spawned++;
      }
    } else {
      this.emitAccum = 0.018; // ready for responsive instant burst on next hold
    }

    let activeCount = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        continue;
      }
      activeCount++;
      this.vy[i] -= 0.72 * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] = Math.max(originY - 0.01, this.py[i] + this.vy[i] * dt);
      this.pz[i] += this.vz[i] * dt;
      this.rot[i] += 5.5 * dt;
    }

    return activeCount;
  }
}
