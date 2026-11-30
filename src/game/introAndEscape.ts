export const INTRO_DURATION = 25.0;
export const ESCAPE_DURATION = 3.4;

export interface IntroCaptionSegment {
  until: number;
  title: string;
  text: string;
}

export type IntroLanguage = 'bn' | 'en';

export const INTRO_CAPTIONS_EN: IntroCaptionSegment[] = [
  {
    until: 0.17,
    title: 'Exam Hall · 1/6',
    text: "Exam time. Bangla first—and I'm not ready!",
  },
  {
    until: 0.34,
    title: 'Stay Calm',
    text: 'Breathe. First, find my seat.',
  },
  {
    until: 0.51,
    title: 'Sir Is Watching',
    text: "He's right there. Don't get caught!",
  },
  {
    until: 0.68,
    title: 'The Plan',
    text: "Jubayer's already writing. His notebook is my plan!",
  },
  {
    until: 0.85,
    title: 'Wait for a Chance',
    text: 'Copy while Sir sleeps. Stop when he moves.',
  },
  {
    until: 1.01,
    title: 'Get Ready',
    text: "Take your seat. Six papers, then we're out!",
  },
];

export const INTRO_CAPTIONS_BN: IntroCaptionSegment[] = [
  {
    until: 0.17,
    title: 'পরীক্ষার হল · ১/৬',
    text: 'পরীক্ষা শুরু—প্রথম পত্র বাংলা, আর আমি একদম প্রস্তুত নই!',
  },
  {
    until: 0.34,
    title: 'শান্ত হও',
    text: 'একটু দম নিয়ে নিই। আগে নিজের সিটটা খুঁজে নিই।',
  },
  {
    until: 0.51,
    title: 'স্যার সামনেই',
    text: 'স্যার ঠিক সামনে—ধরা পড়লে শেষ!',
  },
  {
    until: 0.68,
    title: 'গোপন প্ল্যান',
    text: 'জুবায়ের তো লিখেই চলেছে। ওর খাতাটাই ভরসা!',
  },
  {
    until: 0.85,
    title: 'সুযোগের অপেক্ষা',
    text: 'স্যার ঘুমালে কপি করব, নড়লেই হাত থামাব।',
  },
  {
    until: 1.01,
    title: 'প্রস্তুত হও',
    text: 'সিটে বসো—ছয়টি পত্র শেষ করেই বের হতে হবে!',
  },
];

// Keep the original export name available for callers that use the default English captions.
export const INTRO_CAPTIONS = INTRO_CAPTIONS_EN;

export interface CameraCutscenePose {
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  roll: number;
  fov: number;
  doorAngle: number;
  captionTitle: string;
  captionText: string;
}

export interface IntroClassmatePose {
  x: number;
  y: number;
  z: number;
  rotY: number;
  walkPhase: number;
  isWalking: boolean;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

interface Waypoint3 {
  t: number;
  x: number;
  y: number;
  z: number;
}

function samplePiecewiseSmooth(
  points: Waypoint3[],
  t: number
): { x: number; y: number; z: number } {
  const ct = clamp01(t);
  if (ct <= points[0].t) return { x: points[0].x, y: points[0].y, z: points[0].z };
  const last = points[points.length - 1];
  if (ct >= last.t) return { x: last.x, y: last.y, z: last.z };

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (ct >= a.t && ct <= b.t) {
      const local = smoothstep((ct - a.t) / Math.max(0.0001, b.t - a.t));
      return {
        x: lerp(a.x, b.x, local),
        y: lerp(a.y, b.y, local),
        z: lerp(a.z, b.z, local),
      };
    }
  }
  return { x: last.x, y: last.y, z: last.z };
}

const INTRO_POS_POINTS: Waypoint3[] = [
  { t: 0.0, x: 5.5, y: 1.57, z: -3.35 },
  { t: 0.22, x: 3.75, y: 1.58, z: -2.55 },
  { t: 0.5, x: 3.45, y: 1.56, z: -0.25 },
  { t: 0.76, x: 1.45, y: 1.53, z: 2.15 },
  { t: 1.0, x: 0.0, y: 1.44, z: 2.24 },
];

const INTRO_LOOK_POINTS: Waypoint3[] = [
  { t: 0.0, x: 0.2, y: 1.55, z: -3.1 },
  { t: 0.26, x: 0.25, y: 1.62, z: -4.2 }, // Nervous glance straight at Sir & chalkboard
  { t: 0.52, x: -0.35, y: 1.32, z: -1.4 }, // Scanning the desks & classmates
  { t: 0.72, x: -0.82, y: 1.05, z: 0.55 }, // Spotting Jubayer & his open khata!
  { t: 1.0, x: 0.12, y: 1.05, z: -3.1 }, // Settled seated gameplay framing
];

export function computeIntroCameraPose(
  t01: number,
  language: IntroLanguage = 'bn'
): CameraCutscenePose {
  const t = clamp01(t01);
  const captions = language === 'bn' ? INTRO_CAPTIONS_BN : INTRO_CAPTIONS_EN;
  const pos = samplePiecewiseSmooth(INTRO_POS_POINTS, t);
  const look = samplePiecewiseSmooth(INTRO_LOOK_POINTS, t);

  // Subtle nervous walking bob & anxious lateral look sway that fades out as player sits down
  const walkFade = 1 - smoothstep((t - 0.78) / 0.22);
  const bobY = Math.sin(t * Math.PI * 16) * 0.03 * walkFade;
  const swayX = Math.sin(t * Math.PI * 6.5) * 0.22 * walkFade;
  const nervousRoll = Math.sin(t * Math.PI * 7) * 0.02 * walkFade;

  // Door is wide open at entry and gently closes once everyone enters
  const doorClose = smoothstep((t - 0.58) / 0.34);
  const doorAngle = lerp(-1.55, 0, doorClose);

  let captionTitle = captions[captions.length - 1].title;
  let captionText = captions[captions.length - 1].text;
  for (const seg of captions) {
    if (t <= seg.until) {
      captionTitle = seg.title;
      captionText = seg.text;
      break;
    }
  }

  return {
    posX: pos.x,
    posY: pos.y + bobY,
    posZ: pos.z,
    lookX: look.x + swayX,
    lookY: look.y + Math.sin(t * Math.PI * 4) * 0.045 * walkFade,
    lookZ: look.z,
    roll: nervousRoll,
    fov: 64,
    doorAngle,
    captionTitle,
    captionText,
  };
}

const INTRO_WALKER_TARGETS = [
  { seatX: 2.1, seatZ: -1.14, startAt: 0.0, arriveAt: 0.48 },
  { seatX: 2.1, seatZ: 0.51, startAt: 0.08, arriveAt: 0.62 },
  { seatX: 1.82, seatZ: 1.64, startAt: 0.14, arriveAt: 0.72 },
];

export function computeIntroClassmatePose(
  walkerIndex: number,
  t01: number
): IntroClassmatePose {
  const cfg =
    INTRO_WALKER_TARGETS[
      Math.max(0, Math.min(INTRO_WALKER_TARGETS.length - 1, walkerIndex))
    ];
  const localT = clamp01(
    (t01 - cfg.startAt) / Math.max(0.01, cfg.arriveAt - cfg.startAt)
  );

  if (localT >= 1) {
    return {
      x: cfg.seatX,
      y: 0,
      z: cfg.seatZ,
      rotY: 0,
      walkPhase: 0,
      isWalking: false,
    };
  }

  // Path: doorway -> outer aisle (x = 3.25) -> seatZ -> slide into desk seat
  const pts: Waypoint3[] = [
    { t: 0.0, x: 5.5, y: 0.14, z: -3.35 },
    { t: 0.32, x: 3.35, y: 0.14, z: -2.45 },
    { t: 0.75, x: 3.25, y: 0.14, z: cfg.seatZ + 0.12 },
    { t: 1.0, x: cfg.seatX, y: 0.0, z: cfg.seatZ },
  ];
  const p = samplePiecewiseSmooth(pts, localT);
  const sitDownBlend = smoothstep((localT - 0.82) / 0.18);
  const strideBob = Math.abs(Math.sin(localT * Math.PI * 10)) * 0.045 * (1 - sitDownBlend);

  const yaw = localT < 0.75 ? Math.PI : lerp(Math.PI, 0, sitDownBlend);

  return {
    x: p.x,
    y: p.y + strideBob,
    z: p.z,
    rotY: yaw,
    walkPhase: localT * Math.PI * 12,
    isWalking: true,
  };
}

const ESCAPE_POS_POINTS: Waypoint3[] = [
  { t: 0.0, x: 0.0, y: 1.44, z: 2.24 },
  { t: 0.18, x: 0.42, y: 1.66, z: 2.15 }, // Stand up from desk
  { t: 0.44, x: 2.25, y: 1.65, z: 1.1 }, // Sprint past back row into wide right aisle
  { t: 0.72, x: 3.35, y: 1.64, z: -1.75 }, // Sprint up aisle toward open doorway
  { t: 0.88, x: 4.85, y: 1.62, z: -3.28 }, // Bursting through doorframe
  { t: 1.0, x: 7.05, y: 1.6, z: -3.35 }, // Out into the lit hallway corridor
];

const ESCAPE_LOOK_POINTS: Waypoint3[] = [
  { t: 0.0, x: 0.12, y: 1.15, z: -2.5 },
  { t: 0.2, x: 4.2, y: 1.35, z: -2.5 }, // Lock eyes onto the open door!
  { t: 0.65, x: 5.2, y: 1.42, z: -3.35 },
  { t: 1.0, x: 8.6, y: 1.48, z: -3.35 },
];

export function computeEscapeCameraPose(t01: number, language: IntroLanguage = 'en'): CameraCutscenePose {
  const t = clamp01(t01);
  const pos = samplePiecewiseSmooth(ESCAPE_POS_POINTS, t);
  const look = samplePiecewiseSmooth(ESCAPE_LOOK_POINTS, t);

  const runWeight = smoothstep((t - 0.16) / 0.15);
  const strideBob = Math.abs(Math.sin(t * Math.PI * 16)) * 0.065 * runWeight;
  const roll = Math.sin(t * Math.PI * 16) * 0.032 * runWeight;
  const fov = lerp(64, 73, smoothstep((t - 0.14) / 0.45));
  const doorAngle = lerp(0, -1.65, smoothstep(t / 0.26));

  const captionText = language === 'bn'
    ? t < 0.42
      ? 'Higher Math ১০০%! উঠে দরজার দিকে দৌড়াও!'
      : 'দৌড় দে—স্যার দেখার আগেই হল থেকে পালা!'
    : t < 0.42
      ? 'Higher Math 100%! Stand up & sprint for the door!'
      : 'Run! Escape before Sir sees you!';

  return {
    posX: pos.x,
    posY: pos.y + strideBob,
    posZ: pos.z,
    lookX: look.x,
    lookY: look.y,
    lookZ: look.z,
    roll,
    fov,
    doorAngle,
    captionTitle: language === 'bn' ? 'Higher Math ১০০%' : 'Higher Math 100%',
    captionText,
  };
}
