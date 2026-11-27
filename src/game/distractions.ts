export type DistractionType = 'paper_plane' | 'desk_note';

export interface DistractionState {
  active: boolean;
  type: DistractionType;
  prompt: string;
  direction: -1 | 1; // -1 = right-to-left, 1 = left-to-right
  elapsed: number;
  duration: number;
  progress: number; // 0..1
}

export interface PaperPlanePose {
  visible: boolean;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

export const PAPER_PLANE_PROMPTS = [
  'Paper plane incoming! Keep your eyes on the khata!',
  'Backbencher threw a note — ignore it and copy!',
  'Flying cheat sheet! Do not panic!',
];

export const DESK_NOTE_PROMPTS = [
  'Psst! Neighbor says #4 is C — watch Sir!',
  'Topper just turned the page! Copy fast!',
  'Chalk snapped up front — stay sharp!',
  'Sir-er choshma jhikmik kortese — dhora khaba naki?!',
  'Bell bajbe ekhoni! Hath kape keno bhai?!',
];

export class DistractionScheduler {
  public state: DistractionState = {
    active: false,
    type: 'paper_plane',
    prompt: '',
    direction: 1,
    elapsed: 0,
    duration: 2.6,
    progress: 0,
  };

  private cooldown = 5.5;

  public reset(rng: () => number = Math.random): void {
    this.state = {
      active: false,
      type: 'paper_plane',
      prompt: '',
      direction: 1,
      elapsed: 0,
      duration: 2.6,
      progress: 0,
    };
    this.cooldown = 4.5 + rng() * 3.5;
  }

  public step(
    rawDt: number,
    isPlaying: boolean,
    progress: number,
    rng: () => number = Math.random
  ): { triggered: DistractionType | null } {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    if (!isPlaying) {
      return { triggered: null };
    }

    if (this.state.active) {
      this.state.elapsed += dt;
      this.state.progress = Math.min(
        1,
        this.state.elapsed / Math.max(0.1, this.state.duration)
      );
      if (this.state.elapsed >= this.state.duration) {
        this.state.active = false;
        this.state.progress = 1;
        this.cooldown = 6.0 + rng() * 5.0;
      }
      return { triggered: null };
    }

    // Only trigger distractions in the active mid-run window so start/finish stay clean
    if (progress < 10 || progress > 94) {
      return { triggered: null };
    }

    this.cooldown -= dt;
    if (this.cooldown <= 0) {
      const isPlane = rng() < 0.65;
      const type: DistractionType = isPlane ? 'paper_plane' : 'desk_note';
      const pool = isPlane ? PAPER_PLANE_PROMPTS : DESK_NOTE_PROMPTS;
      const prompt = pool[Math.floor(rng() * pool.length)];
      const direction: -1 | 1 = rng() < 0.5 ? 1 : -1;

      this.state = {
        active: true,
        type,
        prompt,
        direction,
        elapsed: 0,
        duration: isPlane ? 2.65 : 2.35,
        progress: 0,
      };
      return { triggered: type };
    }

    return { triggered: null };
  }
}

export function computePaperPlanePose(state: DistractionState): PaperPlanePose {
  if (!state.active || state.type !== 'paper_plane') {
    return {
      visible: false,
      x: 0,
      y: -5,
      z: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
    };
  }

  const p = Math.max(0, Math.min(1, state.progress));
  const xSpan = 3.9;
  const x = (p * 2 - 1) * xSpan * state.direction;
  const y = 1.62 + Math.sin(p * Math.PI) * 0.42 + Math.sin(p * Math.PI * 3) * 0.05;
  const z = -1.1 + Math.cos(p * Math.PI) * 0.65;

  // Point nose along +X or -X direction with slight roll bank
  const rotY = state.direction > 0 ? -Math.PI / 2 : Math.PI / 2;
  const rotZ = Math.sin(p * Math.PI * 2.5) * 0.22 * state.direction;
  const rotX = -0.14 + Math.cos(p * Math.PI) * 0.12;

  return {
    visible: true,
    x,
    y,
    z,
    rotX,
    rotY,
    rotZ,
  };
}
