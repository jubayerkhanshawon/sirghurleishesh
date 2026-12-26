import * as THREE from 'three';
import { WritingParticleSystem } from './writingParticles';
import {
  COVER_STYLES,
  DEFAULT_EQUIPPED_COSMETICS,
  EquippedCosmetics,
  PEN_STYLES,
} from './cosmetics';
import { pickRandomMaleNames, sanitizeStudentName } from './studentNames';
import {
  GRAPHICS_QUALITY_PROFILES,
  GraphicsQuality,
} from './graphicsQuality';
import { ClassroomTheme } from './appSettings';
import { CLASSROOM_THEME_PALETTES } from './classroomThemes';
import { getNewYearEvent } from './newYearEvent';

export interface TeacherRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  leftLid: THREE.Mesh;
  rightLid: THREE.Mesh;
  glassesMat: THREE.MeshStandardMaterial;
  faceTargetWorld: THREE.Vector3;
}

export interface PlayerDeskRig {
  root: THREE.Group;
  surfaceMat: THREE.MeshStandardMaterial;
  handPenGroup: THREE.Group;
  paperTexture: THREE.CanvasTexture;
  paperCtx: CanvasRenderingContext2D;
  lastDrawnStep: number;
  phoneScreenMat: THREE.MeshStandardMaterial;
  notebookCoverMat: THREE.MeshStandardMaterial;
  notebookSpineMat: THREE.MeshStandardMaterial;
  penBodyMat: THREE.MeshStandardMaterial;
  penTipMat: THREE.MeshStandardMaterial;
  rubiksCubeGroup: THREE.Group;
  chaiCupGroup: THREE.Group;
  hourglassGroup: THREE.Group;
  trophyGroup: THREE.Group;
  nameplateCtx: CanvasRenderingContext2D;
  nameplateTexture: THREE.CanvasTexture;
}

export interface ConfettiPool {
  mesh: THREE.InstancedMesh;
  active: boolean;
  update: (dt: number) => void;
  burst: () => void;
  reset: () => void;
  setCount: (count: number) => void;
}

export interface WritingParticlePool {
  mesh: THREE.InstancedMesh;
  readonly activeCount: number;
  update: (
    dt: number,
    isWriting: boolean,
    originX: number,
    originY: number,
    originZ: number
  ) => void;
  reset: () => void;
  setCount: (count: number) => void;
}

export interface AtmosphereDust {
  update: (dt: number, quality: GraphicsQuality) => void;
}

function setClassmatePartTransform(
  mesh: THREE.InstancedMesh,
  instance: number,
  dummy: THREE.Object3D,
  rootX: number,
  rootY: number,
  rootZ: number,
  rotationY: number,
  offsetX: number,
  offsetY: number,
  offsetZ: number,
  rotationX = 0
): void {
  const cosY = Math.cos(rotationY);
  const sinY = Math.sin(rotationY);
  dummy.position.set(
    rootX + offsetX * cosY + offsetZ * sinY,
    rootY + offsetY,
    rootZ - offsetX * sinY + offsetZ * cosY
  );
  dummy.rotation.set(rotationX, rotationY, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  mesh.setMatrixAt(instance, dummy.matrix);
}

export interface ClassmateRig {
  root: THREE.Group;
  torso: THREE.Mesh;
  headGroup: THREE.Group;
  rightArmPivot: THREE.Group;
  phaseOffset: number;
  seatX: number;
  seatZ: number;
  walkerIndex: number;
  instanceIndex: number;
}

export interface JubayerRig {
  root: THREE.Group;
  torso: THREE.Mesh;
  headGroup: THREE.Group;
  rightArmPivot: THREE.Group;
  penMesh: THREE.Mesh;
  notebookGroup: THREE.Group;
  notebookBasePos: THREE.Vector3;
  notebookBaseRotY: number;
  flipPagePivot: THREE.Group;
}

export interface ClassroomSceneRefs {
  scene: THREE.Scene;
  teacher: TeacherRig;
  playerDesk: PlayerDeskRig;
  classmates: ClassmateRig[];
  jubayer: JubayerRig;
  doorPivot: THREE.Group;
  ceilingFanPivot: THREE.Group;
  clockSecondHandPivot: THREE.Group;
  boardCtx: CanvasRenderingContext2D;
  boardTexture: THREE.CanvasTexture;
  neighborPaperCtx: CanvasRenderingContext2D;
  neighborPaperTexture: THREE.CanvasTexture;
  jubayerNotebookTarget: THREE.Vector3;
  lastBoardSubject: number;
  paperPlane: THREE.Group;
  confetti: ConfettiPool;
  writingParticles: WritingParticlePool;
  atmosphereDust: AtmosphereDust;
  hemi: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  podiumLampLight: THREE.PointLight;
  deskAccentLight: THREE.PointLight;
  doorEscapeLight: THREE.PointLight;
  windowGlowMat: THREE.MeshStandardMaterial;
  windowPoolMat: THREE.MeshBasicMaterial;
  corridorGlowMat: THREE.MeshStandardMaterial;
  fog: THREE.FogExp2;
  updateStudentNames: (playerName: string, rerollClassmates?: boolean) => void;
  updateClassmateInstances: (index: number, x: number, y: number, z: number, rotationY: number, walkPhase?: number, isWalking?: boolean) => void;
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  setTheme: (theme: ClassroomTheme) => void;
  dispose: () => void;
}

function createWoodTexture(maxAnisotropy: number, quality: GraphicsQuality): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const c = document.createElement('canvas');
  const scale = quality === 'low' ? 1 : 2;
  c.width = 512 * scale;
  c.height = 512 * scale;
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#725037';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 140; i++) {
    const y = (i / 140) * 512;
    const alpha = 0.035 + (i % 5) * 0.018;
    ctx.strokeStyle = i % 2 === 0 ? `rgba(30, 18, 9, ${alpha})` : `rgba(190, 143, 91, ${alpha})`;
    ctx.lineWidth = 2 + (i % 4);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(160, y + Math.sin(i) * 5, 340, y - Math.cos(i) * 5, 512, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(36, 22, 12, 0.32)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 512; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const b = document.createElement('canvas');
  b.width = 256 * scale;
  b.height = 256 * scale;
  const bctx = b.getContext('2d')!;
  bctx.scale(scale, scale);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    bctx.strokeStyle = i % 2 === 0 ? '#686868' : '#969696';
    bctx.lineWidth = 1.5;
    bctx.beginPath();
    const y = (i / 90) * 256;
    bctx.moveTo(0, y);
    bctx.lineTo(256, y);
    bctx.stroke();
  }
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  return { map, bumpMap };
}

function createWallSurfaceTexture(maxAnisotropy: number, quality: GraphicsQuality): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  const scale = quality === 'low' ? 1 : 2;
  canvas.width = 256 * scale;
  canvas.height = 256 * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#3c464c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 720; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const alpha = 0.018 + (i % 4) * 0.006;
    ctx.fillStyle = i % 2 ? `rgba(194, 204, 196, ${alpha})` : `rgba(13, 23, 28, ${alpha})`;
    ctx.fillRect(x, y, 1 + (i % 3), 1 + (i % 2));
  }
  // Very soft vertical plaster washes break up the large wall planes.
  for (let x = 24; x < 256; x += 64) {
    const wash = ctx.createLinearGradient(x - 9, 0, x + 9, 0);
    wash.addColorStop(0, 'rgba(12, 22, 27, 0)');
    wash.addColorStop(0.5, 'rgba(12, 22, 27, 0.075)');
    wash.addColorStop(1, 'rgba(12, 22, 27, 0)');
    ctx.fillStyle = wash;
    ctx.fillRect(x - 9, 0, 18, 256);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 1.5);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

const CHALKBOARD_SUBJECT_NAMES = [
  'BANGLA',
  'ENGLISH',
  'PHYSICS',
  'CHEMISTRY',
  'BIOLOGY',
  'HIGHER MATH',
] as const;

export function drawChalkboardSubject(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  subjectIndex = 0
): void {
  const scaleX = tex.image.width / 1024;
  const scaleY = tex.image.height / 512;
  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  const idx = Math.max(0, Math.min(CHALKBOARD_SUBJECT_NAMES.length - 1, subjectIndex));
  const title = CHALKBOARD_SUBJECT_NAMES[idx];

  // Deep dark forest chalkboard
  const grad = ctx.createRadialGradient(512, 240, 60, 512, 256, 560);
  grad.addColorStop(0, '#18362a');
  grad.addColorStop(1, '#0d1e17');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle chalk smudge clouds
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = `rgba(220, 240, 230, ${0.015 + (i % 3) * 0.008})`;
    ctx.beginPath();
    ctx.ellipse(
      80 + ((i * 197) % 860),
      60 + ((i * 113) % 390),
      40 + (i % 5) * 18,
      18 + (i % 4) * 10,
      (i % 6) * 0.3,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // Only show the current subject name prominently + crisp chalk underline
  ctx.save();
  ctx.fillStyle = 'rgba(246, 250, 242, 0.94)';
  ctx.strokeStyle = 'rgba(240, 246, 236, 0.8)';
  ctx.textBaseline = 'alphabetic';
  ctx.font = idx === 5 ? 'bold 74px Georgia, serif' : 'bold 84px Georgia, serif';
  ctx.fillText(title, 66, 152);

  // Hand-drawn double chalk underline
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 174);
  ctx.lineTo(540, 172);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 195, 105, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(72, 186);
  ctx.lineTo(440, 184);
  ctx.stroke();

  // Procedural Subject-Related Chalk Graphics
  const chalkMain = 'rgba(238, 248, 240, 0.88)';
  const chalkAccent = 'rgba(255, 195, 105, 0.88)';
  const chalkBlue = 'rgba(135, 210, 255, 0.85)';

  if (idx === 0) {
    // BANGLA: Stylized Bengali-inspired letter/matra calligraphy + classic sahitya book & nib
    // Left-lower decorative book
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(90, 270);
    ctx.quadraticCurveTo(175, 248, 255, 272);
    ctx.quadraticCurveTo(335, 248, 420, 270);
    ctx.lineTo(420, 410);
    ctx.quadraticCurveTo(335, 390, 255, 412);
    ctx.quadraticCurveTo(175, 390, 90, 410);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(255, 272);
    ctx.lineTo(255, 412);
    ctx.stroke();
    // Script lines inside book
    for (let row = 0; row < 4; row++) {
      const y = 306 + row * 24;
      ctx.beginPath();
      ctx.moveTo(116, y);
      ctx.lineTo(232, y - 3);
      ctx.moveTo(280, y - 3);
      ctx.lineTo(396, y);
      ctx.stroke();
    }

    // Right side: Large stylized Bengali-inspired glyph (অ / ক matra calligraphy) + ornamental flourish
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 6;
    // Matra (horizontal top bar)
    ctx.beginPath();
    ctx.moveTo(640, 145);
    ctx.lineTo(910, 145);
    ctx.stroke();
    // Vertical stem + right curve
    ctx.beginPath();
    ctx.moveTo(855, 145);
    ctx.lineTo(855, 368);
    ctx.stroke();
    // Sweeping inner spiral & counter curve inspired by Bangla script
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(715, 225, 34, 0, Math.PI * 1.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(745, 232);
    ctx.bezierCurveTo(790, 315, 650, 390, 620, 275);
    ctx.bezierCurveTo(605, 220, 655, 180, 695, 180);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(785, 285);
    ctx.quadraticCurveTo(820, 255, 855, 270);
    ctx.stroke();
    // Decorative lotus/alpona petals underneath
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(765, 418, 28, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(660, 418);
    ctx.quadraticCurveTo(765, 385, 870, 418);
    ctx.stroke();
  } else if (idx === 1) {
    // ENGLISH: "ABC" block + Quotation Marks + Open Book & Feathered Quill
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 4;
    ctx.strokeRect(80, 238, 220, 108);
    ctx.fillStyle = chalkAccent;
    ctx.font = 'bold 58px Georgia, serif';
    ctx.fillText('ABC', 120, 312);

    // Classic quotation marks + verse scroll lines below
    ctx.fillStyle = chalkMain;
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('“ ”', 336, 306);
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 3;
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(86, 382 + r * 26);
      ctx.lineTo(430 - r * 35, 382 + r * 26);
      ctx.stroke();
    }

    // Right side: Open Book + Quill Feather + Inkwell
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(585, 290);
    ctx.quadraticCurveTo(685, 265, 755, 294);
    ctx.quadraticCurveTo(830, 265, 925, 290);
    ctx.lineTo(925, 428);
    ctx.quadraticCurveTo(830, 405, 755, 430);
    ctx.quadraticCurveTo(685, 405, 585, 428);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(755, 294);
    ctx.lineTo(755, 430);
    ctx.stroke();

    // Quill angled into inkwell
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(775, 265);
    ctx.quadraticCurveTo(845, 145, 930, 92);
    ctx.quadraticCurveTo(895, 195, 815, 245);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(775, 265);
    ctx.lineTo(895, 128);
    ctx.stroke();
  } else if (idx === 2) {
    // PHYSICS: Bohr Atom Orbits + Pendulum + Transverse Wave
    // Swinging Pendulum on bottom-left
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(110, 236);
    ctx.lineTo(310, 236);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(210, 236);
    ctx.lineTo(286, 376);
    ctx.stroke();
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(210, 236);
    ctx.lineTo(210, 405);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(294, 390, 22, 0, Math.PI * 2);
    ctx.stroke();

    // Transverse Wave underneath
    ctx.strokeStyle = chalkBlue;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let x = 350; x <= 530; x += 4) {
      const y = 370 + Math.sin((x - 350) * 0.08) * 34;
      if (x === 350) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Right side: Bohr Atom with 3 tilted electron orbits
    const cx = 770;
    const cy = 268;
    ctx.fillStyle = chalkAccent;
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();

    const angles = [0.2, 1.25, -0.85];
    angles.forEach((ang, i) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.strokeStyle = i === 1 ? chalkBlue : chalkMain;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 155, 52, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = chalkAccent;
      ctx.beginPath();
      ctx.arc(155 * Math.cos(i * 1.4), 52 * Math.sin(i * 1.4), 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  } else if (idx === 3) {
    // CHEMISTRY: Hexagonal Benzene Ring + Bubbling Erlenmeyer Flask
    // Benzene Ring + bonds on left
    const bx = 225;
    const by = 328;
    const r = 82;
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 - Math.PI / 6;
      const px = bx + r * Math.cos(a);
      const py = by + r * Math.sin(a);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    // Aromatic inner ring
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(bx, by, 48, 0, Math.PI * 2);
    ctx.stroke();
    // Attached bond branches
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(bx + r * Math.cos(-Math.PI / 6), by + r * Math.sin(-Math.PI / 6));
    ctx.lineTo(bx + 135, by - 64);
    ctx.moveTo(bx - r * Math.cos(-Math.PI / 6), by + r * Math.sin(-Math.PI / 6));
    ctx.lineTo(bx - 135, by - 64);
    ctx.stroke();

    // Right side: Erlenmeyer Flask with liquid wave & bubbles
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(735, 118);
    ctx.lineTo(805, 118);
    ctx.moveTo(745, 118);
    ctx.lineTo(745, 206);
    ctx.lineTo(645, 412);
    ctx.quadraticCurveTo(640, 428, 662, 428);
    ctx.lineTo(878, 428);
    ctx.quadraticCurveTo(900, 428, 895, 412);
    ctx.lineTo(795, 206);
    ctx.lineTo(795, 118);
    ctx.stroke();

    // Liquid surface + bubbles
    ctx.strokeStyle = chalkBlue;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(678, 344);
    ctx.quadraticCurveTo(730, 328, 770, 344);
    ctx.quadraticCurveTo(815, 360, 862, 344);
    ctx.stroke();

    ctx.strokeStyle = chalkAccent;
    [
      [742, 382, 10],
      [786, 368, 7],
      [766, 290, 9],
      [776, 172, 8],
      [796, 86, 11],
      [754, 62, 7],
    ].forEach(([cx, cy, rad]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (idx === 4) {
    // BIOLOGY: Veined Leaf + Nucleus Cell on left, Tall DNA Double-Helix on right
    // Cell + Nucleus
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(205, 326, 108, 74, -0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = chalkAccent;
    ctx.beginPath();
    ctx.arc(205, 326, 30, 0, Math.PI * 2);
    ctx.stroke();
    // Organelles
    ctx.strokeStyle = chalkBlue;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(145, 298, 22, 10, 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(264, 348, 20, 10, -0.4, 0, Math.PI * 2);
    ctx.stroke();

    // Botanical Leaf next to cell
    ctx.strokeStyle = chalkMain;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(355, 405);
    ctx.quadraticCurveTo(375, 265, 485, 242);
    ctx.quadraticCurveTo(470, 375, 355, 405);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(342, 418);
    ctx.lineTo(485, 242);
    ctx.stroke();

    // Right side: DNA Double Helix
    const hx = 770;
    for (let y = 78; y <= 442; y += 28) {
      const t = (y - 78) * 0.036;
      const x1 = hx + Math.sin(t) * 76;
      const x2 = hx - Math.sin(t) * 76;
      ctx.strokeStyle = chalkAccent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
    }
    ctx.lineWidth = 5;
    ctx.strokeStyle = chalkMain;
    ctx.beginPath();
    for (let y = 72; y <= 448; y += 6) {
      const x = hx + Math.sin((y - 78) * 0.036) * 76;
      if (y === 72) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = chalkBlue;
    ctx.beginPath();
    for (let y = 72; y <= 448; y += 6) {
      const x = hx - Math.sin((y - 78) * 0.036) * 76;
      if (y === 72) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else {
    // HIGHER MATH: X/Y Coordinate Axes + Sine Wave + Parabola + Right Triangle + Integral Symbol
    // Integral Curve / Right Triangle on left
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(96, 408);
    ctx.lineTo(270, 408);
    ctx.lineTo(96, 250);
    ctx.closePath();
    ctx.stroke();
    // Right-angle square marker
    ctx.strokeRect(96, 384, 24, 24);

    // Stylish chalk Integral symbol beside triangle
    ctx.fillStyle = chalkMain;
    ctx.font = 'italic bold 92px Georgia, serif';
    ctx.fillText('∫', 330, 380);
    ctx.font = 'italic 36px Georgia, serif';
    ctx.fillText('f(x) dx', 376, 362);

    // Right side: X/Y Coordinate Plane with Parabola + Sine Wave
    const ox = 755;
    const oy = 290;
    ctx.strokeStyle = 'rgba(235, 245, 238, 0.65)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(565, oy);
    ctx.lineTo(955, oy);
    ctx.moveTo(ox, 92);
    ctx.lineTo(ox, 446);
    ctx.stroke();

    // Upward Parabola y = a*x^2
    ctx.strokeStyle = chalkAccent;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    for (let dx = -128; dx <= 128; dx += 4) {
      const px = ox + dx;
      const py = oy + 76 - (dx * dx) * 0.0145;
      if (dx === -128) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Sine Wave
    ctx.strokeStyle = chalkBlue;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 575; x <= 945; x += 5) {
      const y = oy - Math.sin((x - ox) * 0.042) * 68;
      if (x === 575) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  tex.needsUpdate = true;
  ctx.restore();
}

function createChalkboardTexture(maxAnisotropy: number, quality: GraphicsQuality): {
  tex: THREE.CanvasTexture;
  ctx: CanvasRenderingContext2D;
} {
  const c = document.createElement('canvas');
  const scale = quality === 'low' ? 1 : 2;
  c.width = 1024 * scale;
  c.height = 512 * scale;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  drawChalkboardSubject(ctx, tex, 0);
  return { tex, ctx };
}

function createWallBumpTexture(quality: GraphicsQuality): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  const scale = quality === 'low' ? 1 : 2;
  c.width = 256 * scale;
  c.height = 256 * scale;
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const v = 112 + (i % 32);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  g.addColorStop(0.55, 'rgba(0, 0, 0, 0.3)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function drawNotebookProgress(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  progress: number,
  subjectTitle = 'BANGLA · 1/6'
): void {
  const scale = ctx.canvas.width >= 1024 ? ctx.canvas.width / 512 : 1;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const w = ctx.canvas.width / scale;
  const h = ctx.canvas.height / scale;
  const clamped = Math.max(0, Math.min(100, progress));
  const isPageTwo = clamped >= 50 && !subjectTitle.startsWith('JUBAYER');
  const pageProgress = subjectTitle.startsWith('JUBAYER')
    ? clamped
    : isPageTwo
    ? (clamped - 50) * 2
    : clamped * 2;

  // Clean paper background (warm cream; slight page-turn tint on sheet 2)
  ctx.fillStyle = isPageTwo ? '#f6efe0' : '#f2ead8';
  ctx.fillRect(0, 0, w, h);

  // Subtle folded sheet edge shadow on left when on Page 2
  if (isPageTwo) {
    const foldGrad = ctx.createLinearGradient(0, 0, 22, 0);
    foldGrad.addColorStop(0, 'rgba(60, 40, 20, 0.22)');
    foldGrad.addColorStop(1, 'rgba(60, 40, 20, 0)');
    ctx.fillStyle = foldGrad;
    ctx.fillRect(0, 0, 22, h);
  }

  // Ruled blue lines
  ctx.strokeStyle = '#a8bed4';
  ctx.lineWidth = 2;
  for (let y = 76; y < h - 20; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Red vertical margin
  ctx.strokeStyle = '#d47a74';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, h);
  ctx.stroke();

  // Header + Page indicator
  ctx.fillStyle = '#2a2d36';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(subjectTitle, 80, 52);
  if (!subjectTitle.startsWith('JUBAYER')) {
    ctx.fillStyle = '#64748b';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(isPageTwo ? 'P.2/2' : 'P.1/2', w - 68, 50);
  }

  // Hand-written ink lines proportional to current page progress (11 lines)
  const totalLines = 11;
  const filledUnits = (pageProgress / 100) * totalLines;

  ctx.strokeStyle = '#1b3575';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';

  for (let lineIdx = 0; lineIdx < totalLines; lineIdx++) {
    const lineFill = Math.max(0, Math.min(1, filledUnits - lineIdx));
    if (lineFill <= 0) break;

    const yBase = 104 + lineIdx * 34;
    const xStart = 78;
    const maxLen = 365 - (lineIdx % 3 === 2 ? 75 : 0);
    const xEnd = xStart + maxLen * lineFill;

    ctx.beginPath();
    ctx.moveTo(xStart, yBase);
    for (let x = xStart + 10; x <= xEnd; x += 10) {
      const seedOffset = isPageTwo ? 4.7 : 0;
      const wave =
        Math.sin(x * 0.35 + lineIdx * 2.1 + seedOffset) * 3.5 +
        Math.cos(x * 0.7 + seedOffset) * 1.8;
      ctx.lineTo(x, yBase + wave);
    }
    ctx.stroke();
  }

  if (clamped >= 100 && !subjectTitle.startsWith('JUBAYER')) {
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 3;
    ctx.strokeRect(w - 118, h - 54, 92, 32);
    ctx.fillStyle = '#15803d';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText('DONE ✓', w - 106, h - 32);
  }

  tex.needsUpdate = true;
}

function createTeacherRig(
  disposables: Array<{ dispose: () => void }>,
  contactTex: THREE.CanvasTexture
): TeacherRig {
  const root = new THREE.Group();
  root.position.set(0.35, 0, -4.35);

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  // Materials with varied roughness/metalness
  const shoeMat = track(new THREE.MeshStandardMaterial({ color: 0x161414, roughness: 0.32, metalness: 0.15 }));
  const trouserMat = track(new THREE.MeshStandardMaterial({ color: 0x22252d, roughness: 0.85, metalness: 0.04 }));
  const vestMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.88, metalness: 0.02 }));
  const shirtMat = track(new THREE.MeshStandardMaterial({ color: 0xd9cfc0, roughness: 0.72, metalness: 0.02 }));
  const tieMat = track(new THREE.MeshStandardMaterial({ color: 0xb8511e, roughness: 0.55, metalness: 0.05 }));
  const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xc98f68, roughness: 0.62, metalness: 0.02 }));
  const hairMat = track(new THREE.MeshStandardMaterial({ color: 0x1a181c, roughness: 0.9, metalness: 0.04 }));
  const frameMat = track(new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.25, metalness: 0.85 }));
  const chalkMat = track(new THREE.MeshStandardMaterial({ color: 0xf6f6f0, roughness: 0.95 }));

  // Contact shadow disc grounded at y = 0.015
  const shadowGeo = track(new THREE.CircleGeometry(0.62, 24));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    })
  );
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Shoes & Trousers (bottom-center grounded)
  const shoeGeo = track(new THREE.BoxGeometry(0.16, 0.09, 0.28));
  const legGeo = track(new THREE.CylinderGeometry(0.095, 0.08, 0.78, 12));

  [-0.14, 0.14].forEach((x) => {
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(x, 0.045, -0.02);
    shoe.castShadow = true;
    bodyGroup.add(shoe);

    const leg = new THREE.Mesh(legGeo, trouserMat);
    leg.position.set(x, 0.48, 0);
    leg.castShadow = true;
    bodyGroup.add(leg);
  });

  // Torso (Sweater vest + shirt collar + tie)
  const torsoGeo = track(new THREE.BoxGeometry(0.54, 0.68, 0.28));
  const torso = new THREE.Mesh(torsoGeo, vestMat);
  torso.position.set(0, 1.21, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const shoulderGeo = track(new THREE.BoxGeometry(0.22, 0.2, 0.3));
  [-1, 1].forEach((side) => {
    const shoulder = new THREE.Mesh(shoulderGeo, shirtMat);
    shoulder.position.set(side * 0.23, 1.43, 0.005);
    shoulder.rotation.z = side * -0.06;
    shoulder.castShadow = true;
    bodyGroup.add(shoulder);
  });

  const collarGeo = track(new THREE.BoxGeometry(0.24, 0.12, 0.29));
  const collar = new THREE.Mesh(collarGeo, shirtMat);
  collar.position.set(0, 1.51, 0.01);
  bodyGroup.add(collar);

  const tieGeo = track(new THREE.BoxGeometry(0.075, 0.36, 0.03));
  const tie = new THREE.Mesh(tieGeo, tieMat);
  tie.position.set(0, 1.27, -0.155);
  bodyGroup.add(tie);

  // Head Group (facing -Z initially when Sir's yaw = 0, so face features are on -Z side!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.76, 0);
  bodyGroup.add(headGroup);

  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.095, 0.14, 12)), skinMat);
  neck.position.set(0, -0.14, 0);
  headGroup.add(neck);

  const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.36, 0.31)), skinMat);
  head.position.set(0, 0.05, 0);
  head.castShadow = true;
  headGroup.add(head);

  // Hair cap + sideburns
  const hairTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.1, 0.33)), hairMat);
  hairTop.position.set(0, 0.23, 0.01);
  headGroup.add(hairTop);

  const hairBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.33, 0.22, 0.08)), hairMat);
  hairBack.position.set(0, 0.1, 0.145);
  headGroup.add(hairBack);

  // Nose, Mustache & Brows on -Z side (front of Sir's face; when Sir turns yaw=PI he faces +Z toward player!)
  const nose = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.09, 0.07)), skinMat);
  nose.position.set(0, 0.03, -0.175);
  headGroup.add(nose);

  const stache = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.045, 0.04)), hairMat);
  stache.position.set(0, -0.045, -0.165);
  headGroup.add(stache);

  // Thick Glasses (Frames + Glinting Semi-Translucent Lenses + Eyes & Eyelids for sleep/wake)
  const glassesMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd8ecff,
      emissive: 0x1f354d,
      emissiveIntensity: 0.4,
      roughness: 0.08,
      metalness: 0.85,
      transparent: true,
      opacity: 0.45,
    })
  );
  const scleraMat = track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
  const pupilMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 }));
  const lidMat = track(new THREE.MeshStandardMaterial({ color: 0xb67b56, roughness: 0.68 }));

  const scleraGeo = track(new THREE.BoxGeometry(0.088, 0.058, 0.015));
  const pupilGeo = track(new THREE.BoxGeometry(0.032, 0.036, 0.018));
  const lidGeo = track(new THREE.BoxGeometry(0.094, 0.062, 0.02));
  const lensGeo = track(new THREE.BoxGeometry(0.105, 0.075, 0.012));
  const rimGeo = track(new THREE.BoxGeometry(0.125, 0.095, 0.018));

  const eyeParts: THREE.Mesh[] = [];
  [-0.078, 0.078].forEach((x) => {
    const sclera = new THREE.Mesh(scleraGeo, scleraMat);
    sclera.position.set(x, 0.085, -0.156);
    headGroup.add(sclera);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(x, 0.085, -0.16);
    headGroup.add(pupil);

    const lid = new THREE.Mesh(lidGeo, lidMat);
    lid.position.set(x, 0.085, -0.163);
    lid.scale.y = 0.08;
    headGroup.add(lid);
    eyeParts.push(lid);

    const rim = new THREE.Mesh(rimGeo, frameMat);
    rim.position.set(x, 0.085, -0.166);
    headGroup.add(rim);

    const lens = new THREE.Mesh(lensGeo, glassesMat);
    lens.position.set(x, 0.085, -0.172);
    headGroup.add(lens);
  });
  const [leftLid, rightLid] = eyeParts;

  const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.02, 0.02)), frameMat);
  bridge.position.set(0, 0.09, -0.168);
  headGroup.add(bridge);

  // Expressive Eyebrows
  const browGeo = track(new THREE.BoxGeometry(0.11, 0.028, 0.03));
  const leftBrow = new THREE.Mesh(browGeo, hairMat);
  leftBrow.position.set(-0.078, 0.15, -0.172);
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, hairMat);
  rightBrow.position.set(0.078, 0.15, -0.172);
  headGroup.add(rightBrow);

  // Right Arm (writes on chalkboard at -Z)
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 1.48, 0);
  bodyGroup.add(rightArmPivot);

  const upperArmGeo = track(new THREE.BoxGeometry(0.13, 0.34, 0.13));
  const sleeveRight = new THREE.Mesh(upperArmGeo, shirtMat);
  sleeveRight.position.set(0, -0.14, 0);
  sleeveRight.castShadow = true;
  rightArmPivot.add(sleeveRight);

  const cuffGeo = track(new THREE.BoxGeometry(0.115, 0.055, 0.115));
  const rightCuff = new THREE.Mesh(cuffGeo, shirtMat);
  rightCuff.position.set(0, -0.29, -0.09);
  rightArmPivot.add(rightCuff);

  const forearmRight = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.3, 0.1)), skinMat);
  forearmRight.position.set(0, -0.26, -0.2);
  forearmRight.rotation.x = Math.PI * 0.42;
  rightArmPivot.add(forearmRight);

  const writingHand = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.075, 0.105)), skinMat);
  writingHand.position.set(0, -0.31, -0.34);
  rightArmPivot.add(writingHand);

  const chalk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 8)), chalkMat);
  chalk.rotation.x = Math.PI / 2;
  chalk.position.set(0, -0.22, -0.37);
  rightArmPivot.add(chalk);

  // Left Arm (holding wooden pointer/ruler)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.48, 0);
  bodyGroup.add(leftArmPivot);

  const sleeveLeft = new THREE.Mesh(upperArmGeo, shirtMat);
  sleeveLeft.position.set(0, -0.15, 0);
  sleeveLeft.castShadow = true;
  leftArmPivot.add(sleeveLeft);

  const leftCuff = new THREE.Mesh(cuffGeo, shirtMat);
  leftCuff.position.set(0, -0.29, -0.03);
  leftArmPivot.add(leftCuff);

  const handLeft = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.14, 0.09)), skinMat);
  handLeft.position.set(0, -0.36, 0);
  leftArmPivot.add(handLeft);

  const ruler = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.035, 0.02, 0.65)),
    track(new THREE.MeshStandardMaterial({ color: 0xb67d38, roughness: 0.45 }))
  );
  ruler.position.set(0, -0.4, -0.24);
  leftArmPivot.add(ruler);

  return {
    root,
    bodyGroup,
    headGroup,
    rightArmPivot,
    leftArmPivot,
    leftBrow,
    rightBrow,
    leftLid,
    rightLid,
    glassesMat,
    faceTargetWorld: new THREE.Vector3(0.35, 1.81, -4.35),
  };
}

function createPlayerDeskRig(
  disposables: Array<{ dispose: () => void }>,
  woodTex: { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture },
  maxAnisotropy: number,
  quality: GraphicsQuality
): PlayerDeskRig {
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  root.position.set(0, 0, 1.48);

  const deskWoodMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.015,
      color: 0xd8a87c,
      roughness: 0.58,
      metalness: 0.05,
    })
  );
  const legMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x20242c,
      roughness: 0.35,
      metalness: 0.8,
    })
  );

  // Desktop slab + beveled lip + legs
  const deskTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.55, 0.07, 0.92)), deskWoodMat);
  deskTop.position.set(0, 0.78, 0);
  deskTop.receiveShadow = true;
  deskTop.castShadow = true;
  root.add(deskTop);

  const deskApron = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.12, 0.8)), legMetalMat);
  deskApron.position.set(0, 0.69, 0);
  root.add(deskApron);

  const legGeo = track(new THREE.CylinderGeometry(0.025, 0.022, 0.76, 10));
  [
    [-0.68, -0.36],
    [0.68, -0.36],
    [-0.68, 0.36],
    [0.68, 0.36],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, legMetalMat);
    leg.position.set(lx, 0.38, lz);
    root.add(leg);
  });

  // Notebook / Assignment Paper (dynamic canvas texture)
  const paperCanvas = document.createElement('canvas');
  const paperSize = quality === 'low' ? 512 : 1024;
  paperCanvas.width = paperSize;
  paperCanvas.height = paperSize;
  const paperCtx = paperCanvas.getContext('2d')!;
  const paperTexture = track(new THREE.CanvasTexture(paperCanvas));
  paperTexture.colorSpace = THREE.SRGBColorSpace;
  paperTexture.anisotropy = maxAnisotropy;
  drawNotebookProgress(paperCtx, paperTexture, 0);

  const notebookCoverMat = track(
    new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.82 })
  );
  const notebookCover = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.56, 0.02, 0.68)),
    notebookCoverMat
  );
  notebookCover.position.set(-0.04, 0.825, -0.06);
  notebookCover.rotation.y = 0.06;
  root.add(notebookCover);

  const notebookSpineMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.45, metalness: 0.25 })
  );
  const notebookSpine = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.036, 0.024, 0.685)),
    notebookSpineMat
  );
  notebookSpine.position.set(-0.305, 0.827, -0.044);
  notebookSpine.rotation.y = 0.06;
  root.add(notebookSpine);

  const paperMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.52, 0.012, 0.64)),
    track(new THREE.MeshStandardMaterial({ map: paperTexture, roughness: 0.9, metalness: 0 }))
  );
  paperMesh.position.set(-0.04, 0.84, -0.06);
  paperMesh.rotation.y = 0.06;
  paperMesh.receiveShadow = true;
  root.add(paperMesh);

  // Stacked Textbook + Geometry Box + Eraser on Left for foreground framing
  const bookCover = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.055, 0.42)),
    track(new THREE.MeshStandardMaterial({ color: 0x7a3419, roughness: 0.78 }))
  );
  bookCover.position.set(-0.52, 0.842, -0.1);
  bookCover.rotation.y = -0.18;
  bookCover.castShadow = true;
  root.add(bookCover);

  const geoBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.18, 0.024, 0.088)),
    track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.25, metalness: 0.82 }))
  );
  geoBox.position.set(-0.46, 0.882, -0.06);
  geoBox.rotation.y = 0.26;
  root.add(geoBox);

  const eraser = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.05, 0.016, 0.028)),
    track(new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.85 }))
  );
  eraser.position.set(-0.27, 0.823, 0.2);
  eraser.rotation.y = -0.35;
  root.add(eraser);

  // Sneaky Phone / Cheat Reference on Right
  const phoneBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.14, 0.014, 0.26)),
    track(new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.25, metalness: 0.85 }))
  );
  phoneBody.position.set(0.42, 0.824, -0.06);
  phoneBody.rotation.y = -0.22;
  root.add(phoneBody);

  const phoneScreenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.15,
      roughness: 0.15,
    })
  );
  const phoneScreen = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.12, 0.23)),
    phoneScreenMat
  );
  phoneScreen.rotation.x = -Math.PI / 2;
  phoneScreen.position.y = 0.008;
  phoneBody.add(phoneScreen);

  // Unlockable 3D Desk Companions (placed on upper-right desk corner, clearly visible in 1st-person view)
  // 1) Mini Puzzle Cube (composite cubies)
  const rubiksCubeGroup = new THREE.Group();
  rubiksCubeGroup.position.set(0.36, 0.816, -0.35);
  rubiksCubeGroup.rotation.y = 0.48;
  rubiksCubeGroup.scale.setScalar(1.25);
  rubiksCubeGroup.visible = false;
  root.add(rubiksCubeGroup);

  const cubeCore = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.07, 0.07, 0.07)),
    track(new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 }))
  );
  cubeCore.position.y = 0.045;
  rubiksCubeGroup.add(cubeCore);

  const stickerColors = [
    0xef4444, 0x3b82f6, 0xfbbf24, 0x22c55e,
    0xf97316, 0xf8fafc, 0x38bdf8, 0xf43f5e,
  ];
  const cubieGeo = track(new THREE.BoxGeometry(0.038, 0.038, 0.038));
  for (let ci = 0; ci < 8; ci++) {
    const cubieMat = track(
      new THREE.MeshStandardMaterial({
        color: stickerColors[ci],
        roughness: 0.28,
        metalness: 0.08,
      })
    );
    const ix = (ci & 1) === 0 ? -0.023 : 0.023;
    const iy = (ci & 2) === 0 ? 0.024 : 0.066;
    const iz = (ci & 4) === 0 ? -0.023 : 0.023;
    const cubie = new THREE.Mesh(cubieGeo, cubieMat);
    cubie.position.set(ix, iy, iz);
    rubiksCubeGroup.add(cubie);
  }

  // 2) Canteen Chai Cup (saucer + cup + warm tea + handle)
  const chaiCupGroup = new THREE.Group();
  chaiCupGroup.position.set(0.36, 0.816, -0.35);
  chaiCupGroup.rotation.y = -0.35;
  chaiCupGroup.scale.setScalar(1.25);
  chaiCupGroup.visible = false;
  root.add(chaiCupGroup);

  const ceramicMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.25, metalness: 0.05 })
  );
  const saucer = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.068, 0.048, 0.012, 16)),
    ceramicMat
  );
  saucer.position.y = 0.006;
  chaiCupGroup.add(saucer);

  const cupWall = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.044, 0.034, 0.068, 16)),
    ceramicMat
  );
  cupWall.position.y = 0.044;
  chaiCupGroup.add(cupWall);

  const teaSurface = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.039, 0.039, 0.006, 14)),
    track(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.15 }))
  );
  teaSurface.position.y = 0.076;
  chaiCupGroup.add(teaSurface);

  const cupHandle = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.018, 0.005, 8, 14)),
    ceramicMat
  );
  cupHandle.position.set(0.044, 0.046, 0);
  chaiCupGroup.add(cupHandle);

  // 3) Brass Hourglass (base + cap + pillars + sand bulbs)
  const hourglassGroup = new THREE.Group();
  hourglassGroup.position.set(0.36, 0.816, -0.35);
  hourglassGroup.scale.setScalar(1.25);
  hourglassGroup.visible = false;
  root.add(hourglassGroup);

  const hgBrassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.24, metalness: 0.88 })
  );
  const hgGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.55,
    })
  );
  const hgSandMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.9 })
  );
  const hgCapGeo = track(new THREE.CylinderGeometry(0.046, 0.046, 0.012, 14));
  const hgBot = new THREE.Mesh(hgCapGeo, hgBrassMat);
  hgBot.position.y = 0.006;
  hourglassGroup.add(hgBot);
  const hgTop = new THREE.Mesh(hgCapGeo, hgBrassMat);
  hgTop.position.y = 0.118;
  hourglassGroup.add(hgTop);

  const hgPillarGeo = track(new THREE.CylinderGeometry(0.004, 0.004, 0.105, 8));
  [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang) => {
    const pillar = new THREE.Mesh(hgPillarGeo, hgBrassMat);
    pillar.position.set(Math.cos(ang) * 0.036, 0.062, Math.sin(ang) * 0.036);
    hourglassGroup.add(pillar);
  });

  const hgBulbGeo = track(new THREE.ConeGeometry(0.03, 0.048, 12));
  const hgLowerBulb = new THREE.Mesh(hgBulbGeo, hgGlassMat);
  hgLowerBulb.position.y = 0.036;
  hourglassGroup.add(hgLowerBulb);
  const hgUpperBulb = new THREE.Mesh(hgBulbGeo, hgGlassMat);
  hgUpperBulb.rotation.x = Math.PI;
  hgUpperBulb.position.y = 0.088;
  hourglassGroup.add(hgUpperBulb);

  const hgSandPile = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.024, 0.026, 12)),
    hgSandMat
  );
  hgSandPile.position.y = 0.025;
  hourglassGroup.add(hgSandPile);

  // 4) Backbench Trophy (plinth + stem + bowl + rim)
  const trophyGroup = new THREE.Group();
  trophyGroup.position.set(0.36, 0.816, -0.35);
  trophyGroup.scale.setScalar(1.25);
  trophyGroup.visible = false;
  root.add(trophyGroup);

  const trophyGoldMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.18, metalness: 0.9 })
  );
  const trophyBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.085, 0.03, 0.085)),
    track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.35 }))
  );
  trophyBase.position.y = 0.015;
  trophyGroup.add(trophyBase);

  const trophyStem = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.018, 0.045, 12)),
    trophyGoldMat
  );
  trophyStem.position.y = 0.052;
  trophyGroup.add(trophyStem);

  const trophyBowl = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.042, 0.018, 0.055, 14)),
    trophyGoldMat
  );
  trophyBowl.position.y = 0.098;
  trophyGroup.add(trophyBowl);

  const trophyRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.041, 0.0045, 8, 16)),
    trophyGoldMat
  );
  trophyRim.rotation.x = Math.PI / 2;
  trophyRim.position.y = 0.125;
  trophyGroup.add(trophyRim);

  // Articulated Player Hand + Pen Group
  const handPenGroup = new THREE.Group();
  handPenGroup.position.set(0.22, 0.87, 0.16);
  root.add(handPenGroup);

  const sleeve = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.052, 0.062, 0.28, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.88 }))
  );
  sleeve.rotation.x = Math.PI * 0.42;
  sleeve.rotation.z = 0.3;
  sleeve.position.set(0.08, -0.01, 0.14);
  handPenGroup.add(sleeve);

  const hand = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.085, 0.05, 0.12)),
    track(new THREE.MeshStandardMaterial({ color: 0xc68a63, roughness: 0.65 }))
  );
  hand.position.set(-0.01, 0.01, 0.01);
  hand.rotation.y = 0.35;
  hand.castShadow = true;
  handPenGroup.add(hand);

  const penBodyMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.7 })
  );
  const penBody = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.01, 0.24, 10)),
    penBodyMat
  );
  penBody.rotation.x = -Math.PI * 0.3;
  penBody.rotation.z = 0.35;
  penBody.position.set(-0.055, 0.045, -0.045);
  handPenGroup.add(penBody);

  const penTipMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.2, metalness: 0.9 })
  );
  const penTip = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.01, 0.035, 8)),
    penTipMat
  );
  penTip.rotation.x = Math.PI * 0.7;
  penTip.rotation.z = -0.35;
  penTip.position.set(-0.095, -0.005, -0.125);
  handPenGroup.add(penTip);

  // Player's Own 3D Desk Nameplate on front edge of desk
  const playerPlateCanvas = document.createElement('canvas');
  playerPlateCanvas.width = 256;
  playerPlateCanvas.height = 96;
  const playerPlateCtx = playerPlateCanvas.getContext('2d')!;
  const playerPlateTex = track(new THREE.CanvasTexture(playerPlateCanvas));
  playerPlateTex.colorSpace = THREE.SRGBColorSpace;
  playerPlateTex.anisotropy = maxAnisotropy;
  drawDeskNameplateCanvas(playerPlateCtx, playerPlateTex, 'YOUR NAME');

  const playerPlateGroup = new THREE.Group();
  playerPlateGroup.position.set(-0.34, 0.816, -0.35);
  playerPlateGroup.rotation.y = 0.22;

  const playerPlateBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.018, 0.085)),
    track(new THREE.MeshStandardMaterial({ color: 0x291c13, roughness: 0.65 }))
  );
  playerPlateBase.position.y = 0.009;
  playerPlateGroup.add(playerPlateBase);

  const playerPlateFace = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.3, 0.1, 0.02)),
    track(
      new THREE.MeshStandardMaterial({
        map: playerPlateTex,
        emissiveMap: playerPlateTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.16,
        roughness: 0.4,
        metalness: 0.14,
      })
    )
  );
  playerPlateFace.position.set(0, 0.058, 0);
  playerPlateFace.rotation.x = -0.28;
  playerPlateGroup.add(playerPlateFace);
  root.add(playerPlateGroup);

  const deskRig: PlayerDeskRig = {
    root,
    surfaceMat: deskWoodMat,
    handPenGroup,
    paperTexture,
    paperCtx,
    lastDrawnStep: -1,
    phoneScreenMat,
    notebookCoverMat,
    notebookSpineMat,
    penBodyMat,
    penTipMat,
    rubiksCubeGroup,
    chaiCupGroup,
    hourglassGroup,
    trophyGroup,
    nameplateCtx: playerPlateCtx,
    nameplateTexture: playerPlateTex,
  };
  applyDeskCosmetics(deskRig, DEFAULT_EQUIPPED_COSMETICS);

  return deskRig;
}

function drawDeskNameplateCanvas(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  rawName: string
): void {
  const clean = sanitizeStudentName(rawName).toUpperCase() || 'YOUR NAME';
  ctx.fillStyle = '#141923';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 86);
  ctx.fillStyle = '#fef3c7';
  const fontSize = clean.length <= 7 ? 42 : clean.length <= 10 ? 33 : 25;
  ctx.font = `bold ${fontSize}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 128, 50, 224);
  tex.needsUpdate = true;
}

export function applyDeskCosmetics(
  desk: PlayerDeskRig,
  equipped: EquippedCosmetics
): void {
  const pen =
    PEN_STYLES.find((p) => p.id === equipped.penId) ?? PEN_STYLES[0];
  desk.penBodyMat.color.setHex(pen.primaryColor);
  desk.penTipMat.color.setHex(pen.accentColor);

  const cover =
    COVER_STYLES.find((c) => c.id === equipped.coverId) ?? COVER_STYLES[0];
  desk.notebookCoverMat.color.setHex(cover.primaryColor);
  desk.notebookSpineMat.color.setHex(cover.accentColor);

  desk.rubiksCubeGroup.visible = equipped.deskItemId === 'rubiks_cube';
  desk.chaiCupGroup.visible = equipped.deskItemId === 'chai_cup';
  desk.hourglassGroup.visible = equipped.deskItemId === 'brass_hourglass';
  desk.trophyGroup.visible = equipped.deskItemId === 'golden_trophy';
}

function createPaperPlaneRig(
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.visible = false;

  const paperMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4efe4,
      roughness: 0.9,
      metalness: 0,
      side: THREE.DoubleSide,
    })
  );
  const foldLineMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd6cfc0,
      roughness: 0.85,
      side: THREE.DoubleSide,
    })
  );

  // Left and right swept wings
  const leftWingGeo = track(new THREE.BufferGeometry());
  leftWingGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, -0.22,
        -0.19, 0.015, 0.14,
        -0.015, 0.005, 0.14,
      ]),
      3
    )
  );
  leftWingGeo.computeVertexNormals();
  group.add(new THREE.Mesh(leftWingGeo, paperMat));

  const rightWingGeo = track(new THREE.BufferGeometry());
  rightWingGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, -0.22,
        0.015, 0.005, 0.14,
        0.19, 0.015, 0.14,
      ]),
      3
    )
  );
  rightWingGeo.computeVertexNormals();
  group.add(new THREE.Mesh(rightWingGeo, paperMat));

  // Center vertical fuselage keel
  const keelGeo = track(new THREE.BufferGeometry());
  keelGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(
      new Float32Array([
        0, 0, -0.22,
        0, -0.055, 0.13,
        0, 0.005, 0.14,
      ]),
      3
    )
  );
  keelGeo.computeVertexNormals();
  group.add(new THREE.Mesh(keelGeo, foldLineMat));

  return group;
}

function createConfettiPool(
  scene: THREE.Scene,
  disposables: Array<{ dispose: () => void }>,
  count = 140
): ConfettiPool {
  const geo = new THREE.PlaneGeometry(0.11, 0.06);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
  });
  disposables.push(geo, mat);

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);

  const palette = [0xf59e0b, 0xfbbf24, 0x10b981, 0x38bdf8, 0xf43f5e, 0xfef3c7];
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    color.setHex(palette[i % palette.length]);
    mesh.setColorAt(i, color);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const pz = new Float32Array(count);
  const vx = new Float32Array(count);
  const vy = new Float32Array(count);
  const vz = new Float32Array(count);
  const rx = new Float32Array(count);
  const ry = new Float32Array(count);
  const rz = new Float32Array(count);

  const dummy = new THREE.Object3D();
  let active = false;
  let activeCount = count;

  const burst = () => {
    active = true;
    mesh.visible = true;
    for (let i = 0; i < activeCount; i++) {
      px[i] = (Math.random() - 0.5) * 4.5;
      py[i] = 1.6 + Math.random() * 1.4;
      pz[i] = -1.5 + Math.random() * 4.0;
      vx[i] = (Math.random() - 0.5) * 2.8;
      vy[i] = 1.5 + Math.random() * 3.5;
      vz[i] = (Math.random() - 0.5) * 2.5;
      rx[i] = Math.random() * Math.PI * 2;
      ry[i] = Math.random() * Math.PI * 2;
      rz[i] = Math.random() * Math.PI * 2;
    }
  };

  const reset = () => {
    active = false;
    mesh.visible = false;
  };

  const setCount = (nextCount: number) => {
    activeCount = Math.max(0, Math.min(count, Math.floor(nextCount)));
    mesh.count = activeCount;
    if (activeCount === 0) reset();
  };

  const update = (dt: number) => {
    if (!active) return;
    for (let i = 0; i < activeCount; i++) {
      vy[i] -= 4.2 * dt;
      px[i] += vx[i] * dt;
      py[i] += vy[i] * dt;
      pz[i] += vz[i] * dt;
      rx[i] += 4.5 * dt;
      ry[i] += 3.2 * dt;
      if (py[i] < 0.05) {
        py[i] = 3.8 + Math.random() * 0.8;
        vy[i] = -0.5;
      }
      dummy.position.set(px[i], py[i], pz[i]);
      dummy.rotation.set(rx[i], ry[i], rz[i]);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    mesh,
    get active() {
      return active;
    },
    burst,
    reset,
    setCount,
    update,
  };
}

function createWritingParticlePool(
  deskRoot: THREE.Group,
  disposables: Array<{ dispose: () => void }>,
  count = 32
): WritingParticlePool {
  const sys = new WritingParticleSystem(count);
  let activeCount = count;
  const geo = new THREE.OctahedronGeometry(0.0085, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
  });
  disposables.push(geo, mat);

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  deskRoot.add(mesh);

  const palette = [0xfbbf24, 0xfde68a, 0x3b82f6, 0x60a5fa, 0xf59e0b];
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    color.setHex(palette[i % palette.length]);
    mesh.setColorAt(i, color);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const dummy = new THREE.Object3D();

  const reset = () => {
    sys.reset();
    mesh.visible = false;
  };

  const setCount = (nextCount: number) => {
    activeCount = Math.max(0, Math.min(count, Math.floor(nextCount)));
    sys.setActiveCount(activeCount);
    mesh.count = activeCount;
    reset();
  };

  const update = (
    dt: number,
    isWriting: boolean,
    originX: number,
    originY: number,
    originZ: number
  ) => {
    const active = sys.step(dt, isWriting, originX, originY, originZ);
    if (active === 0) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    for (let i = 0; i < activeCount; i++) {
      const s = sys.getNormalizedScale(i);
      if (s <= 0.001) {
        dummy.scale.set(0, 0, 0);
      } else {
        dummy.position.set(sys.px[i], sys.py[i], sys.pz[i]);
        dummy.rotation.set(sys.rot[i], sys.rot[i] * 0.7, 0);
        dummy.scale.setScalar(s);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };

  return {
    mesh,
    get activeCount() {
      return sys.getActiveCount();
    },
    update,
    reset,
    setCount,
  };
}

function createAtmosphereDust(
  scene: THREE.Scene,
  disposables: Array<{ dispose: () => void }>
): AtmosphereDust {
  const count = 36;
  const positions = new Float32Array(count * 3);
  const riseSpeeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const seed = i + 1;
    positions[i * 3] = Math.sin(seed * 12.31) * 4.6;
    positions[i * 3 + 1] = 0.55 + ((seed * 17) % 37) / 10;
    positions[i * 3 + 2] = -4.8 + ((seed * 29) % 81) / 10;
    riseSpeeds[i] = 0.025 + ((seed * 7) % 9) / 180;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setDrawRange(0, 0);
  const material = new THREE.PointsMaterial({
    color: 0xd9e8d5,
    size: 0.026,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    sizeAttenuation: true,
  });
  disposables.push(geometry, material);
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 2;
  scene.add(points);
  return {
    update(dt, quality) {
      if (quality === 'low') {
        points.visible = false;
        return;
      }
      const activeCount = quality === 'high' ? count : 12;
      points.visible = true;
      geometry.setDrawRange(0, activeCount);
      for (let i = 0; i < activeCount; i++) {
        const yIndex = i * 3 + 1;
        positions[yIndex] += riseSpeeds[i] * dt;
        if (positions[yIndex] > 4.15) positions[yIndex] = 0.55 + (i % 7) * 0.12;
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

export function buildClassroomScene(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean,
  quality: GraphicsQuality,
  initialTheme: ClassroomTheme = 'classic'
): ClassroomSceneRefs {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const qualityTextures: THREE.Texture[] = [];

  const scene = new THREE.Scene();
  const bgColor = new THREE.Color(0x39363a);
  scene.background = bgColor;
  const fog = new THREE.FogExp2(0x39363a, 0.04);
  scene.fog = fog;

  const profile = GRAPHICS_QUALITY_PROFILES[quality];
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), profile.anisotropy);
  const woodTex = createWoodTexture(maxAniso, quality);
  track(woodTex.map);
  track(woodTex.bumpMap);
  qualityTextures.push(woodTex.map, woodTex.bumpMap);

  const wallBump = track(createWallBumpTexture(quality));
  const wallSurfaceTex = track(createWallSurfaceTexture(maxAniso, quality));
  qualityTextures.push(wallSurfaceTex);
  const contactTex = track(createContactShadowTexture());
  const boardAsset = createChalkboardTexture(maxAniso, quality);
  const boardTex = track(boardAsset.tex);
  qualityTextures.push(boardTex);
  const boardCtx = boardAsset.ctx;

  // Dynamic Day -> Late Afternoon Lighting Rig (<= 1 shadow caster, <= 4 unshadowed PointLights)
  const hemi = new THREE.HemisphereLight(0xc8dcff, 0x4b3d32, 1.08);
  scene.add(hemi);

  // Warm sunlight balances the cool window fill and classroom accents.
  const keyLight = new THREE.DirectionalLight(0xffd6a3, 2.15);
  keyLight.position.set(-4.8, 5.1, -0.8);
  keyLight.castShadow = !isSoftwareGl && profile.shadows;
  if (!isSoftwareGl) {
    keyLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 16;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const podiumLampLight = new THREE.PointLight(0xffb56a, 3.75, 7.5, 1.9);
  podiumLampLight.position.set(-1.65, 1.72, -4.15);
  scene.add(podiumLampLight);

  const boardGlowLight = new THREE.PointLight(0x6e9b78, 0.9, 6.5, 2.0);
  boardGlowLight.position.set(0, 2.55, -4.6);
  scene.add(boardGlowLight);

  const deskAccentLight = new THREE.PointLight(0xffc07b, 1.2, 3.8, 2.0);
  deskAccentLight.position.set(0.35, 1.65, 1.6);
  scene.add(deskAccentLight);

  const doorEscapeLight = new THREE.PointLight(0xffcf87, 0.75, 6.0, 1.7);
  doorEscapeLight.position.set(6.2, 2.2, -3.35);
  scene.add(doorEscapeLight);

  // Room Architecture (warm, readable classroom palette with cool daylight fill)
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: quality === 'high' ? 0.024 : quality === 'medium' ? 0.016 : 0.008,
      color: 0xc29a70,
      roughness: 0.74,
      metalness: 0.025,
    })
  );
  woodTex.map.repeat.set(4, 4);
  woodTex.bumpMap.repeat.set(4, 4);

  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(11, 13)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: quality === 'low' ? 0x49464a : 0xffffff,
      map: quality === 'low' ? null : wallSurfaceTex,
      bumpMap: quality === 'low' ? null : wallBump,
      bumpScale: quality === 'high' ? 0.012 : quality === 'medium' ? 0.007 : 0,
      roughness: 0.94,
      metalness: 0.01,
    })
  );
  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x463625,
      roughness: 0.7,
      metalness: 0.06,
    })
  );

  // Front, left, right, back walls & ceiling
  const frontWall = new THREE.Mesh(track(new THREE.BoxGeometry(11, 4.5, 0.25)), wallMat);
  frontWall.position.set(0, 2.25, -5.5);
  frontWall.receiveShadow = true;
  scene.add(frontWall);

  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(11, 4.5, 0.25)), wallMat);
  backWall.position.set(0, 2.25, 5.5);
  scene.add(backWall);

  const sideWallGeo = track(new THREE.BoxGeometry(0.25, 4.5, 11.2));
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-5.5, 2.25, 0);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  // Right Wall with Structural Doorway Cutout (z = -4.0..-2.7, height 0..2.45m)
  const rightWallBack = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.25, 4.5, 8.3)),
    wallMat
  );
  rightWallBack.position.set(5.5, 2.25, 1.45);
  rightWallBack.receiveShadow = true;
  scene.add(rightWallBack);

  const rightWallFront = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.25, 4.5, 1.6)),
    wallMat
  );
  rightWallFront.position.set(5.5, 2.25, -4.8);
  rightWallFront.receiveShadow = true;
  scene.add(rightWallFront);

  const rightWallLintel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.25, 2.05, 1.3)),
    wallMat
  );
  rightWallLintel.position.set(5.5, 3.475, -3.35);
  scene.add(rightWallLintel);

  // Wooden Doorway Jambs, Header, Threshold & Hinged Wooden Door
  const jambGeo = track(new THREE.BoxGeometry(0.3, 2.45, 0.08));
  const jambFront = new THREE.Mesh(jambGeo, trimMat);
  jambFront.position.set(5.48, 1.225, -4.02);
  const jambBack = new THREE.Mesh(jambGeo, trimMat);
  jambBack.position.set(5.48, 1.225, -2.68);
  const headerBeam = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.1, 1.44)),
    trimMat
  );
  headerBeam.position.set(5.48, 2.47, -3.35);
  const threshold = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.02, 1.36)),
    track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.7 }))
  );
  threshold.position.set(5.48, 0.01, -3.35);
  scene.add(jambFront, jambBack, headerBeam, threshold);

  // Hinged Door Group (pivots at front jamb z = -4.0 so negative Y rotation swings open inside)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(5.42, 0, -3.98);
  scene.add(doorPivot);

  const doorLeafMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c3921, roughness: 0.62, metalness: 0.05 })
  );
  const doorInsetMat = track(
    new THREE.MeshStandardMaterial({ color: 0x432816, roughness: 0.72, metalness: 0.04 })
  );
  const doorGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    })
  );
  const doorHandleMat = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.22, metalness: 0.9 })
  );

  const doorLeaf = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.06, 2.4, 1.26)),
    doorLeafMat
  );
  doorLeaf.position.set(0, 1.2, 0.63);
  doorPivot.add(doorLeaf);

  const doorLowerPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.08, 0.85, 0.92)),
    doorInsetMat
  );
  doorLowerPanel.position.set(0, 0.62, 0.63);
  doorPivot.add(doorLowerPanel);

  const doorUpperWindow = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.08, 0.68, 0.84)),
    doorGlassMat
  );
  doorUpperWindow.position.set(0, 1.72, 0.63);
  doorPivot.add(doorUpperWindow);

  const doorHandle = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.14, 0.05, 0.14)),
    doorHandleMat
  );
  doorHandle.position.set(-0.02, 1.06, 1.13);
  doorPivot.add(doorHandle);

  // Exterior Warm Hallway Corridor outside doorway (x = 5.5..9.5)
  const corridorFloor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.2, 4.4)),
    track(new THREE.MeshStandardMaterial({ color: 0x3b3228, roughness: 0.72 }))
  );
  corridorFloor.rotation.x = -Math.PI / 2;
  corridorFloor.position.set(7.6, 0.0, -3.35);
  scene.add(corridorFloor);

  const corridorBackMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4a3d2d,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.18,
      roughness: 0.85,
    })
  );
  const corridorFarWall = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.25, 4.2, 4.5)),
    corridorBackMat
  );
  corridorFarWall.position.set(9.4, 2.1, -3.35);
  scene.add(corridorFarWall);

  const corridorSideGeo = track(new THREE.BoxGeometry(4.2, 4.2, 0.2));
  const corridorSideA = new THREE.Mesh(corridorSideGeo, corridorBackMat);
  corridorSideA.position.set(7.5, 2.1, -5.45);
  const corridorSideB = new THREE.Mesh(corridorSideGeo, corridorBackMat);
  corridorSideB.position.set(7.5, 2.1, -1.25);
  scene.add(corridorSideA, corridorSideB);

  const corridorGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 1.8,
    })
  );
  const corridorGlowStrip = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.6, 0.9)),
    corridorGlowMat
  );
  corridorGlowStrip.rotation.x = Math.PI / 2;
  corridorGlowStrip.position.set(7.3, 3.2, -3.35);
  scene.add(corridorGlowStrip);

  const ceiling = new THREE.Mesh(
    track(new THREE.PlaneGeometry(11, 11)),
    track(new THREE.MeshStandardMaterial({ color: 0x343239, roughness: 0.95 }))
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 4.45;
  scene.add(ceiling);

  // Ceiling beams + warm amber pendant fixtures
  const beamGeo = track(new THREE.BoxGeometry(10.8, 0.22, 0.24));
  const fixtureHousingMat = track(new THREE.MeshStandardMaterial({ color: 0x1e212b, roughness: 0.35, metalness: 0.8 }));
  const bulbEmissiveMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffb347,
      emissive: 0xff8c1a,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    })
  );

  [-3.2, -0.4, 2.4].forEach((z) => {
    const beam = new THREE.Mesh(beamGeo, trimMat);
    beam.position.set(0, 4.35, z);
    scene.add(beam);

    [-2.4, 2.4].forEach((px) => {
      const shade = new THREE.Mesh(track(new THREE.ConeGeometry(0.24, 0.16, 16, 1, true)), fixtureHousingMat);
      shade.position.set(px, 3.96, z);
      scene.add(shade);

      const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.07, 12, 12)), bulbEmissiveMat);
      bulb.position.set(px, 3.91, z);
      scene.add(bulb);
    });
  });

  // Slowly spinning 3-blade classroom ceiling fan (centered at z = -0.4)
  const fanMount = new THREE.Group();
  fanMount.position.set(0, 4.24, -0.4);
  scene.add(fanMount);

  const fanRod = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.032, 0.032, 0.42, 10)),
    fixtureHousingMat
  );
  fanRod.position.y = -0.21;
  fanMount.add(fanRod);

  const ceilingFanPivot = new THREE.Group();
  ceilingFanPivot.position.y = -0.44;
  fanMount.add(ceilingFanPivot);

  const fanHub = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.14, 0.16, 0.09, 16)),
    fixtureHousingMat
  );
  ceilingFanPivot.add(fanHub);

  const fanBladeGeo = track(new THREE.BoxGeometry(0.95, 0.018, 0.16));
  const fanBladeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b2618, roughness: 0.62, metalness: 0.08 })
  );
  for (let b = 0; b < 3; b++) {
    const arm = new THREE.Group();
    arm.rotation.y = (b * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(fanBladeGeo, fanBladeMat);
    blade.position.set(0.56, 0, 0);
    blade.rotation.x = 0.14;
    arm.add(blade);
    ceilingFanPivot.add(arm);
  }

  // Subtle architectural wall pilasters + lower wainscoting trim for room depth
  [-4.4, 4.4].forEach((px) => {
    const pilaster = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 4.4, 0.18)), trimMat);
    pilaster.position.set(px, 2.2, -5.36);
    scene.add(pilaster);
  });
  const frontBaseboard = new THREE.Mesh(
    track(new THREE.BoxGeometry(10.8, 0.18, 0.08)),
    trimMat
  );
  frontBaseboard.position.set(0, 0.09, -5.34);
  const leftBaseboard = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.08, 0.18, 10.8)),
    trimMat
  );
  leftBaseboard.position.set(-5.34, 0.09, 0);
  scene.add(frontBaseboard, leftBaseboard);

  const mediumDetailGroup = new THREE.Group();
  mediumDetailGroup.name = 'medium-classroom-details';
  scene.add(mediumDetailGroup);
  const highDetailGroup = new THREE.Group();
  highDetailGroup.name = 'high-classroom-details';
  scene.add(highDetailGroup);
  const railGeo = track(new THREE.BoxGeometry(10.7, 0.055, 0.075));
  const sideRailGeo = track(new THREE.BoxGeometry(0.075, 0.055, 10.6));
  const frontDadoRail = new THREE.Mesh(railGeo, trimMat);
  frontDadoRail.position.set(0, 0.82, -5.34);
  const sideDadoRail = new THREE.Mesh(sideRailGeo, trimMat);
  sideDadoRail.position.set(-5.34, 0.82, 0);
  const pictureRail = new THREE.Mesh(railGeo, trimMat);
  pictureRail.position.set(0, 3.72, -5.34);
  mediumDetailGroup.add(frontDadoRail, sideDadoRail, pictureRail);

  // Left side window slats + soft floor light contrast pools
  const windowGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffa040,
      emissive: 0xd96b18,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    })
  );
  const windowPoolMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xd97724,
      transparent: true,
      opacity: 0.075,
      depthWrite: false,
    })
  );
  const windowPoolGeo = track(new THREE.PlaneGeometry(2.5, 1.35));
  const windowMullionGeo = track(new THREE.BoxGeometry(0.055, 1.82, 0.05));
  const windowCrossbarGeo = track(new THREE.BoxGeometry(0.055, 0.055, 1.16));
  const windowSillGeo = track(new THREE.BoxGeometry(0.16, 0.065, 1.48));
  const windowLatchGeo = track(new THREE.SphereGeometry(0.026, 8, 6));
  [-3.0, -0.8, 1.4].forEach((z) => {
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 2.0, 1.35)), trimMat);
    frame.position.set(-5.34, 2.35, z);
    scene.add(frame);

    const pane = new THREE.Mesh(track(new THREE.PlaneGeometry(1.18, 1.82)), windowGlowMat);
    pane.rotation.y = Math.PI / 2;
    pane.position.set(-5.27, 2.35, z);
    scene.add(pane);

    const mullionNear = new THREE.Mesh(windowMullionGeo, trimMat);
    mullionNear.position.set(-5.20, 2.35, z - 0.38);
    const mullionFar = new THREE.Mesh(windowMullionGeo, trimMat);
    mullionFar.position.set(-5.20, 2.35, z + 0.38);
    const crossbar = new THREE.Mesh(windowCrossbarGeo, trimMat);
    crossbar.position.set(-5.20, 2.35, z);
    const sill = new THREE.Mesh(windowSillGeo, trimMat);
    sill.position.set(-5.22, 1.32, z);
    mediumDetailGroup.add(mullionNear, mullionFar, crossbar, sill);
    const latch = new THREE.Mesh(windowLatchGeo, trimMat);
    latch.position.set(-5.16, 2.36, z);
    highDetailGroup.add(latch);

    const floorPool = new THREE.Mesh(windowPoolGeo, windowPoolMat);
    floorPool.rotation.x = -Math.PI / 2;
    floorPool.position.set(-3.45, 0.012, z);
    scene.add(floorPool);
  });

  // Front Chalkboard & Wooden Frame
  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 2.18, -5.32);
  scene.add(boardGroup);

  if (getNewYearEvent(Date.now()).active) {
    // One instanced draw call, with no extra lights or per-frame animation.
    const count = 18;
    const bulbs = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.035, 6, 4),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      count
    );
    const transform = new THREE.Matrix4();
    const colors = [0xfbbf24, 0x67e8f9, 0xf9a8d4];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      transform.makeTranslation(-2.6 + t * 5.2, 3.65 - Math.sin(t * Math.PI) * 0.17, -5.2);
      bulbs.setMatrixAt(i, transform);
      bulbs.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    }
    scene.add(bulbs);
    const flags = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.09, 3, -Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
      24
    );
    for (let i = 0; i < 24; i++) {
      const t = i / 23;
      transform.makeTranslation(-2.5 + t * 5, 3.56 - Math.sin(t * Math.PI) * 0.17, -5.19);
      flags.setMatrixAt(i, transform);
      flags.setColorAt(i, new THREE.Color(colors[i % colors.length]));
    }
    scene.add(flags);
  }

  // Wall Clock above right side of chalkboard (ticks with exam timer)
  const clockCanvas = document.createElement('canvas');
  const clockSize = quality === 'low' ? 256 : 512;
  clockCanvas.width = clockSize;
  clockCanvas.height = clockSize;
  const clockCtx = clockCanvas.getContext('2d')!;
  clockCtx.scale(clockSize / 256, clockSize / 256);
  clockCtx.fillStyle = '#f8fafc';
  clockCtx.beginPath();
  clockCtx.arc(128, 128, 122, 0, Math.PI * 2);
  clockCtx.fill();
  clockCtx.strokeStyle = '#1e293b';
  clockCtx.lineWidth = 10;
  clockCtx.stroke();
  for (let m = 0; m < 12; m++) {
    const a = (m * Math.PI) / 6;
    clockCtx.strokeStyle = m % 3 === 0 ? '#0f172a' : '#64748b';
    clockCtx.lineWidth = m % 3 === 0 ? 6 : 3;
    clockCtx.beginPath();
    clockCtx.moveTo(128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92);
    clockCtx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
    clockCtx.stroke();
  }
  const clockTex = track(new THREE.CanvasTexture(clockCanvas));
  clockTex.colorSpace = THREE.SRGBColorSpace;

  const wallClockGroup = new THREE.Group();
  wallClockGroup.position.set(3.05, 3.15, -5.33);
  scene.add(wallClockGroup);

  const clockRim = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24)),
    trimMat
  );
  clockRim.rotation.x = Math.PI / 2;
  wallClockGroup.add(clockRim);

  const clockFace = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.28, 24)),
    track(new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.4 }))
  );
  clockFace.position.z = 0.028;
  wallClockGroup.add(clockFace);

  const clockSecondHandPivot = new THREE.Group();
  clockSecondHandPivot.position.z = 0.036;
  wallClockGroup.add(clockSecondHandPivot);
  const secondHand = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.016, 0.21, 0.01)),
    track(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 }))
  );
  secondHand.position.y = 0.085;
  clockSecondHandPivot.add(secondHand);

  // Right-wall Cork Notice Board with pinned exam notices
  const noticeGroup = new THREE.Group();
  noticeGroup.position.set(5.33, 2.25, 0.35);
  noticeGroup.rotation.y = -Math.PI / 2;
  scene.add(noticeGroup);

  const noticeFrame = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.7, 1.05, 0.05)),
    trimMat
  );
  noticeGroup.add(noticeFrame);
  const corkBoard = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.56, 0.9, 0.06)),
    track(new THREE.MeshStandardMaterial({ color: 0x8c5a32, roughness: 0.92 }))
  );
  noticeGroup.add(corkBoard);
  [
    { x: -0.46, y: 0.14, col: 0xfef3c7, rot: -0.06 },
    { x: 0.02, y: 0.08, col: 0xe0f2fe, rot: 0.05 },
    { x: 0.48, y: -0.08, col: 0xfee2e2, rot: -0.04 },
  ].forEach((n) => {
    const note = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.36, 0.44)),
      track(new THREE.MeshStandardMaterial({ color: n.col, roughness: 0.85 }))
    );
    // Keep the papers just above the cork face so they cannot clip into it.
    note.position.set(n.x, n.y, 0.092);
    note.rotation.z = n.rot;
    noticeGroup.add(note);
  });

  const boardMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(4.8, 2.1)),
    track(new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.85, metalness: 0.02 }))
  );
  boardMesh.receiveShadow = true;
  boardGroup.add(boardMesh);

  const frameH = track(new THREE.BoxGeometry(5.04, 0.12, 0.12));
  const frameV = track(new THREE.BoxGeometry(0.12, 2.22, 0.12));
  const topFrame = new THREE.Mesh(frameH, trimMat);
  topFrame.position.set(0, 1.09, 0.02);
  const botFrame = new THREE.Mesh(frameH, trimMat);
  botFrame.position.set(0, -1.09, 0.05);
  const leftFrame = new THREE.Mesh(frameV, trimMat);
  leftFrame.position.set(-2.46, 0, 0.02);
  const rightFrame = new THREE.Mesh(frameV, trimMat);
  rightFrame.position.set(2.46, 0, 0.02);
  boardGroup.add(topFrame, botFrame, leftFrame, rightFrame);

  const boardCapMat = track(new THREE.MeshStandardMaterial({ color: 0xc89a4b, roughness: 0.3, metalness: 0.78 }));
  const boardCapGeo = track(new THREE.SphereGeometry(0.032, 10, 8));
  [[-2.46, -1.08], [-2.46, 1.08], [2.46, -1.08], [2.46, 1.08]].forEach(([x, y]) => {
    const cap = new THREE.Mesh(boardCapGeo, boardCapMat);
    cap.position.set(x, 2.18 + y, -5.22);
    cap.castShadow = true;
    highDetailGroup.add(cap);
  });

  // Chalk sticks on tray
  const chalkStickGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 8));
  [
    [-0.9, 0xf8fafc],
    [-0.72, 0xfbbf24],
    [0.65, 0xf8fafc],
  ].forEach(([cx, col]) => {
    const stick = new THREE.Mesh(
      chalkStickGeo,
      track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.92 }))
    );
    stick.rotation.z = Math.PI / 2;
    stick.position.set(cx, -1.01, 0.08);
    boardGroup.add(stick);
  });

  // Teacher's Podium (Composite Group)
  const podium = new THREE.Group();
  podium.position.set(-1.75, 0, -4.15);
  scene.add(podium);
  const podiumDetailGroup = new THREE.Group();
  podiumDetailGroup.position.copy(podium.position);
  highDetailGroup.add(podiumDetailGroup);

  const podiumBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.95, 1.05, 0.62)),
    track(new THREE.MeshStandardMaterial({ map: woodTex.map, color: 0xc69b70, roughness: 0.66 }))
  );
  podiumBody.position.y = 0.525;
  podiumBody.castShadow = true;
  podiumBody.receiveShadow = true;
  podium.add(podiumBody);

  const podiumTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.04, 0.07, 0.7)), trimMat);
  podiumTop.position.y = 1.08;
  podiumTop.castShadow = true;
  podium.add(podiumTop);

  // Brass Podium Lamp
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xd99b38, roughness: 0.25, metalness: 0.88 }));
  const lampBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 14)), brassMat);
  lampBase.position.set(0.24, 1.13, -0.12);
  podium.add(lampBase);

  const lampStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 10)), brassMat);
  lampStem.position.set(0.24, 1.32, -0.12);
  podium.add(lampStem);

  const lampShade = new THREE.Mesh(track(new THREE.ConeGeometry(0.14, 0.12, 16)), brassMat);
  lampShade.position.set(0.2, 1.5, -0.06);
  lampShade.rotation.z = 0.25;
  podium.add(lampShade);

  // Stack of papers on podium
  const podiumPapers = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.28, 0.05, 0.36)),
    track(new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.88 }))
  );
  podiumPapers.position.set(-0.18, 1.14, 0.04);
  podiumPapers.rotation.y = 0.14;
  podium.add(podiumPapers);

  const bookCoverMat = track(new THREE.MeshStandardMaterial({ color: 0x27445b, roughness: 0.74 }));
  const bookPageMat = track(new THREE.MeshStandardMaterial({ color: 0xe7dcc2, roughness: 0.9 }));
  const bookA = new THREE.Mesh(track(new THREE.BoxGeometry(0.27, 0.045, 0.2)), bookCoverMat);
  bookA.position.set(-0.03, 1.145, 0.235);
  bookA.rotation.y = -0.12;
  const bookPages = new THREE.Mesh(track(new THREE.BoxGeometry(0.245, 0.022, 0.18)), bookPageMat);
  bookPages.position.set(-0.03, 1.153, 0.235);
  bookPages.rotation.y = -0.12;
  const bookB = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.04, 0.18)), trimMat);
  bookB.position.set(-0.03, 1.19, 0.235);
  bookB.rotation.y = 0.08;
  podiumDetailGroup.add(bookA, bookPages, bookB);

  const pencilCup = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.065, 0.055, 0.13, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0x526171, roughness: 0.3, metalness: 0.52 }))
  );
  pencilCup.position.set(0.42, 1.18, 0.22);
  podiumDetailGroup.add(pencilCup);
  const pencilGeo = track(new THREE.CylinderGeometry(0.009, 0.004, 0.24, 6));
  const pencilMats = [
    track(new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.48 })),
    track(new THREE.MeshStandardMaterial({ color: 0xef6b52, roughness: 0.48 })),
    track(new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.48 })),
  ];
  pencilMats.forEach((mat, i) => {
    const pencil = new THREE.Mesh(pencilGeo, mat);
    pencil.position.set(0.39 + i * 0.025, 1.34 + (i % 2) * 0.035, 0.22);
    pencil.rotation.z = (i - 1) * 0.12;
    podiumDetailGroup.add(pencil);
  });

  // Neighbor & Classmates' Desks, Chairs, Open Khatas & Seated Students
  const deskPositions: Array<{
    x: number;
    z: number;
    shirt: number;
    hair: number;
    isTopper?: boolean;
  }> = [
    { x: -2.1, z: -1.6, shirt: 0x42556a, hair: 0x161419 },
    { x: 0.0, z: -1.6, shirt: 0x5a3635, hair: 0x1e1815 },
    { x: 2.1, z: -1.6, shirt: 0x3e5546, hair: 0x121318 },
    { x: -2.28, z: 0.05, shirt: 0x4b4455, hair: 0x1b1718 },
    { x: 0.0, z: 0.05, shirt: 0x46535e, hair: 0x141416 },
    { x: 2.1, z: 0.05, shirt: 0x76563a, hair: 0x1a1514 },
    // Jubayer sitting at the adjacent desk next to the player
    { x: -1.06, z: 0.58, shirt: 0x354f82, hair: 0x121216, isTopper: true },
    // Right-side neighbor
    { x: 1.82, z: 1.18, shirt: 0x4b5949, hair: 0x1a1615 },
  ];

  const otherDeskGeo = track(new THREE.BoxGeometry(1.15, 0.06, 0.65));
  const otherDeskMat = track(new THREE.MeshStandardMaterial({
    color: quality === 'low' ? 0x76583b : 0xffffff,
    map: quality === 'low' ? null : woodTex.map,
    bumpMap: quality === 'low' ? null : woodTex.bumpMap,
    bumpScale: quality === 'high' ? 0.016 : 0.008,
    roughness: 0.72,
    metalness: 0.025,
  }));
  const otherDeskInst = new THREE.InstancedMesh(otherDeskGeo, otherDeskMat, deskPositions.length);
  otherDeskInst.castShadow = !isSoftwareGl;
  otherDeskInst.receiveShadow = true;

  const chairSeatGeo = track(new THREE.BoxGeometry(0.46, 0.05, 0.44));
  const chairMat = track(new THREE.MeshStandardMaterial({ color: 0x252a34, roughness: 0.55, metalness: 0.35 }));
  const chairInst = new THREE.InstancedMesh(chairSeatGeo, chairMat, deskPositions.length);
  const chairBackGeo = track(new THREE.BoxGeometry(0.46, 0.34, 0.045));
  const chairBackInst = new THREE.InstancedMesh(chairBackGeo, chairMat, deskPositions.length);
  const chairUprightGeo = track(new THREE.CylinderGeometry(0.018, 0.018, 0.4, 6));
  const chairUprightInst = new THREE.InstancedMesh(chairUprightGeo, chairMat, deskPositions.length * 2);
  const deskApronGeo = track(new THREE.BoxGeometry(1.02, 0.08, 0.055));
  const deskApronInst = new THREE.InstancedMesh(deskApronGeo, otherDeskMat, deskPositions.length * 2);

  const dummy = new THREE.Object3D();
  deskPositions.forEach(({ x: dx, z: dz }, idx) => {
    dummy.position.set(dx, 0.74, dz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    otherDeskInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(dx, 0.44, dz + 0.46);
    dummy.updateMatrix();
    chairInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(dx, 0.69, dz + 0.67);
    dummy.updateMatrix();
    chairBackInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(dx, 0.68, dz - 0.27);
    dummy.updateMatrix();
    deskApronInst.setMatrixAt(idx * 2, dummy.matrix);
    dummy.position.z = dz + 0.27;
    dummy.updateMatrix();
    deskApronInst.setMatrixAt(idx * 2 + 1, dummy.matrix);

    [-0.19, 0.19].forEach((side, sideIndex) => {
      dummy.position.set(dx + side, 0.64, dz + 0.65);
      dummy.updateMatrix();
      chairUprightInst.setMatrixAt(idx * 2 + sideIndex, dummy.matrix);
    });
  });
  otherDeskInst.instanceMatrix.needsUpdate = true;
  chairInst.instanceMatrix.needsUpdate = true;
  chairBackInst.instanceMatrix.needsUpdate = true;
  chairUprightInst.instanceMatrix.needsUpdate = true;
  deskApronInst.instanceMatrix.needsUpdate = true;
  otherDeskInst.computeBoundingSphere();
  chairInst.computeBoundingSphere();
  otherDeskInst.castShadow = true;
  chairBackInst.castShadow = true;
  deskApronInst.castShadow = true;
  scene.add(otherDeskInst, chairInst, chairBackInst, chairUprightInst, deskApronInst);

  // Desk legs for surrounding desks
  const otherLegGeo = track(new THREE.CylinderGeometry(0.02, 0.02, 0.74, 8));
  const otherLegsInst = new THREE.InstancedMesh(otherLegGeo, chairMat, deskPositions.length * 4);
  let legIdx = 0;
  deskPositions.forEach(({ x: dx, z: dz }) => {
    [
      [-0.5, -0.25],
      [0.5, -0.25],
      [-0.5, 0.25],
      [0.5, 0.25],
    ].forEach(([ox, oz]) => {
      dummy.position.set(dx + ox, 0.37, dz + oz);
      dummy.updateMatrix();
      otherLegsInst.setMatrixAt(legIdx++, dummy.matrix);
    });
  });
  otherLegsInst.instanceMatrix.needsUpdate = true;
  otherLegsInst.computeBoundingSphere();
  scene.add(otherLegsInst);

  // Filled neighbor khata texture (pre-written answers to copy from!)
  const neighborPaperCanvas = document.createElement('canvas');
  const neighborPaperSize = quality === 'low' ? 256 : 512;
  neighborPaperCanvas.width = neighborPaperSize;
  neighborPaperCanvas.height = neighborPaperSize;
  const nCtx = neighborPaperCanvas.getContext('2d')!;
  const neighborPaperTex = track(new THREE.CanvasTexture(neighborPaperCanvas));
  qualityTextures.push(neighborPaperTex);
  neighborPaperTex.colorSpace = THREE.SRGBColorSpace;
  neighborPaperTex.anisotropy = maxAniso;
  drawNotebookProgress(nCtx, neighborPaperTex, 100, 'JUBAYER · BANGLA · 1/6');

  // Shared geometries/materials for seated classmates
  const stuTorsoGeo = track(new THREE.BoxGeometry(0.44, 0.52, 0.24));
  const stuHeadGeo = track(new THREE.BoxGeometry(0.25, 0.27, 0.25));
  const stuHairGeo = track(new THREE.BoxGeometry(0.27, 0.11, 0.27));
  const stuArmGeo = track(new THREE.BoxGeometry(0.1, 0.28, 0.1));
  const stuSkinMat = track(new THREE.MeshStandardMaterial({ color: 0xc88d67, roughness: 0.65 }));
  const stuKhataGeo = track(new THREE.BoxGeometry(0.38, 0.015, 0.48));
  const stuKhataMat = track(new THREE.MeshStandardMaterial({ map: neighborPaperTex, roughness: 0.88 }));
  const topperGlassesMat = track(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.85 }));
  const studentPantsMat = track(new THREE.MeshStandardMaterial({ color: 0x252a34, roughness: 0.82 }));
  const studentShoeMat = track(new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.42, metalness: 0.08 }));
  const studentCollarMat = track(new THREE.MeshStandardMaterial({ color: 0xe7e3d9, roughness: 0.76 }));
  const studentThighGeo = track(new THREE.BoxGeometry(0.15, 0.14, 0.42));
  const studentKneeGeo = track(new THREE.BoxGeometry(0.145, 0.13, 0.16));
  const studentLowerLegGeo = track(new THREE.BoxGeometry(0.13, 0.31, 0.14));
  const studentShoeGeo = track(new THREE.BoxGeometry(0.16, 0.085, 0.26));
  const studentCollarGeo = track(new THREE.BoxGeometry(0.2, 0.055, 0.24));
  const studentHandGeo = track(new THREE.SphereGeometry(0.045, 8, 6));
  const nonTopperCount = deskPositions.filter((d) => !d.isTopper).length;
  const studentThighsInst = new THREE.InstancedMesh(studentThighGeo, studentPantsMat, nonTopperCount * 2);
  const studentKneesInst = new THREE.InstancedMesh(studentKneeGeo, studentPantsMat, nonTopperCount * 2);
  const studentLowerLegsInst = new THREE.InstancedMesh(studentLowerLegGeo, studentPantsMat, nonTopperCount * 2);
  const studentShoesInst = new THREE.InstancedMesh(studentShoeGeo, studentShoeMat, nonTopperCount * 2);
  const studentCollarsInst = new THREE.InstancedMesh(studentCollarGeo, studentCollarMat, nonTopperCount);
  const studentHandsInst = new THREE.InstancedMesh(studentHandGeo, stuSkinMat, nonTopperCount * 2);
  const studentBodyInstances = [
    studentThighsInst,
    studentKneesInst,
    studentLowerLegsInst,
    studentShoesInst,
    studentCollarsInst,
    studentHandsInst,
  ];
  studentBodyInstances.forEach((mesh) => {
    mesh.frustumCulled = false;
    mesh.castShadow = !isSoftwareGl && profile.shadows;
    mesh.receiveShadow = true;
  });

  const jubayerNotebookTarget = new THREE.Vector3(-0.78, 0.795, 0.62);
  let jubayerRig: JubayerRig | null = null;
  const studentBodyDummy = new THREE.Object3D();
  const updateClassmateInstances = (index: number, x: number, y: number, z: number, rotationY: number, walkPhase = 0, isWalking = false) => {
    if (index < 0 || index >= nonTopperCount) return;
    for (let side = 0; side < 2; side++) {
      const sideX = side === 0 ? -0.12 : 0.12;
      const instance = index * 2 + side;
      const stride = isWalking ? Math.sin(walkPhase + side * Math.PI) : 0;
      const lift = isWalking ? Math.max(0, stride) * 0.035 : 0;
      setClassmatePartTransform(studentThighsInst, instance, studentBodyDummy, x, y, z, rotationY, sideX, 0.48, -0.22, stride * 0.18);
      setClassmatePartTransform(studentKneesInst, instance, studentBodyDummy, x, y + lift * 0.5, z, rotationY, sideX, 0.42, -0.42, stride * 0.08);
      setClassmatePartTransform(studentLowerLegsInst, instance, studentBodyDummy, x, y + lift, z, rotationY, sideX, 0.22, -0.39, -Math.max(0, stride) * 0.16);
      setClassmatePartTransform(studentShoesInst, instance, studentBodyDummy, x, y + lift, z, rotationY, sideX, 0.055, -0.39, -Math.max(0, stride) * 0.08);
      setClassmatePartTransform(studentHandsInst, instance, studentBodyDummy, x, y, z, rotationY, side === 0 ? -0.2 : 0.2, 0.79, -0.28);
    }
    setClassmatePartTransform(studentCollarsInst, index, studentBodyDummy, x, y, z, rotationY, 0, 0.98, -0.06);
    for (let meshIndex = 0; meshIndex < studentBodyInstances.length; meshIndex++) {
      studentBodyInstances[meshIndex].instanceMatrix.needsUpdate = true;
    }
  };

  const nameplateBaseGeo = track(new THREE.BoxGeometry(0.32, 0.018, 0.09));
  const nameplateFaceGeo = track(new THREE.BoxGeometry(0.3, 0.11, 0.02));
  const randomMaleNames = pickRandomMaleNames(nonTopperCount, ['JUBAYER']);
  let maleNameCursor = 0;

  const classmateNameplates: Array<{
    name: string;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
  }> = [];

  const createDeskNameplate = (
    initialLabel: string,
    posX: number,
    posY: number,
    posZ: number,
    rotY: number
  ) => {
    const nameCanvas = document.createElement('canvas');
    nameCanvas.width = 256;
    nameCanvas.height = 96;
    const nameCtx = nameCanvas.getContext('2d')!;
    const nameTex = track(new THREE.CanvasTexture(nameCanvas));
    nameTex.colorSpace = THREE.SRGBColorSpace;
    nameTex.anisotropy = maxAniso;
    drawDeskNameplateCanvas(nameCtx, nameTex, initialLabel);

    const nameplateGroup = new THREE.Group();
    nameplateGroup.position.set(posX, posY, posZ);
    nameplateGroup.rotation.y = rotY;

    const plateBase = new THREE.Mesh(nameplateBaseGeo, trimMat);
    plateBase.position.y = 0.009;
    nameplateGroup.add(plateBase);

    const plateFace = new THREE.Mesh(
      nameplateFaceGeo,
      track(
        new THREE.MeshStandardMaterial({
          map: nameTex,
          emissiveMap: nameTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.14,
          roughness: 0.4,
          metalness: 0.16,
        })
      )
    );
    plateFace.position.set(0, 0.062, 0);
    plateFace.rotation.x = -0.22;
    nameplateGroup.add(plateFace);
    scene.add(nameplateGroup);
    return { nameCtx, nameTex };
  };

  const classmates: ClassmateRig[] = [];
  let classmateInstanceCursor = 0;
  deskPositions.forEach(({ x: dx, z: dz, shirt, hair, isTopper }, idx) => {
    const stuGroup = new THREE.Group();
    stuGroup.position.set(dx, 0, dz + 0.46);

    const shirtMat = track(new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 }));
    const hairMat = track(new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9 }));

    const torso = new THREE.Mesh(stuTorsoGeo, shirtMat);
    torso.position.set(0, 0.74, 0);
    torso.rotation.x = -0.14;
    torso.castShadow = !isSoftwareGl;
    stuGroup.add(torso);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.13, -0.05);
    headGroup.rotation.x = 0.28; // Looking down at their own khata
    stuGroup.add(headGroup);

    const head = new THREE.Mesh(stuHeadGeo, stuSkinMat);
    headGroup.add(head);

    const hairTop = new THREE.Mesh(stuHairGeo, hairMat);
    hairTop.position.set(0, 0.12, 0.01);
    headGroup.add(hairTop);

    const leftArm = new THREE.Mesh(stuArmGeo, shirtMat);
    leftArm.position.set(-0.24, 0.79, -0.12);
    leftArm.rotation.x = -0.65;
    stuGroup.add(leftArm);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.24, 0.9, -0.04);
    stuGroup.add(rightArmPivot);

    const rightArm = new THREE.Mesh(stuArmGeo, shirtMat);
    rightArm.position.set(0, -0.11, -0.1);
    rightArm.rotation.x = -0.75;
    rightArmPivot.add(rightArm);

    if (isTopper) {
      // Static 3D model for Jubayer: chair backrest, seated legs, collar, glasses, pen & visible open notebook
      stuGroup.rotation.y = -0.12;
      const jubayerTrouserMat = track(
        new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.85 })
      );
      const jubayerCollarMat = track(
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 })
      );
      const collar = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.22, 0.08, 0.25)),
        jubayerCollarMat
      );
      collar.position.set(0, 0.98, -0.02);
      stuGroup.add(collar);

      // Complete seated legs: forward thighs, bent knees, lower legs, grounded shoes.
      [-0.12, 0.12].forEach((lx) => {
        const thigh = new THREE.Mesh(studentThighGeo, jubayerTrouserMat);
        thigh.position.set(lx, 0.48, -0.22);
        const knee = new THREE.Mesh(studentKneeGeo, jubayerTrouserMat);
        knee.position.set(lx, 0.42, -0.42);
        const lowerLeg = new THREE.Mesh(studentLowerLegGeo, jubayerTrouserMat);
        lowerLeg.position.set(lx, 0.22, -0.39);
        const shoe = new THREE.Mesh(studentShoeGeo, studentShoeMat);
        shoe.position.set(lx, 0.055, -0.39);
        thigh.castShadow = lowerLeg.castShadow = shoe.castShadow = true;
        stuGroup.add(thigh, knee, lowerLeg, shoe);
      });

      // Topper glasses (front rims + side temples visible in 3/4 view) + head angled toward his open notebook
      headGroup.rotation.y = -0.26;
      headGroup.rotation.x = 0.32;
      const specs = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.06, 0.04)), topperGlassesMat);
      specs.position.set(0, 0.01, -0.125);
      headGroup.add(specs);
      const templeGeo = track(new THREE.BoxGeometry(0.02, 0.024, 0.16));
      [-0.125, 0.125].forEach((tx) => {
        const temple = new THREE.Mesh(templeGeo, topperGlassesMat);
        temple.position.set(tx, 0.018, -0.04);
        headGroup.add(temple);
      });

      // Pen held visibly in Jubayer's right hand resting on top of his open notebook
      rightArm.rotation.x = 1.28;
      rightArm.rotation.z = 0.12;
      rightArm.position.set(0.02, -0.04, -0.14);
      const jHand = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.075, 0.055, 0.085)),
        stuSkinMat
      );
      jHand.position.set(0.05, -0.09, -0.3);
      rightArmPivot.add(jHand);

      const jPen = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.012, 0.008, 0.24, 8)),
        track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3, metalness: 0.6 }))
      );
      jPen.position.set(0.06, -0.085, -0.34);
      jPen.rotation.x = Math.PI * 0.34;
      jPen.rotation.z = -0.22;
      rightArmPivot.rotation.x = 0.03;
      rightArmPivot.rotation.z = -0.06;
      rightArmPivot.add(jPen);

      // 3D Desk Nameplate facing back/right toward the player
      createDeskNameplate('JUBAYER', dx + 0.36, 0.77, dz - 0.26, 0.4);

      // Visible open notebook + dark cover backing + animated flipping page on right side of Jubayer's desk
      const notebookBasePos = new THREE.Vector3(
        jubayerNotebookTarget.x,
        0.778,
        jubayerNotebookTarget.z
      );
      const notebookBaseRotY = -0.24;
      const jNotebookGroup = new THREE.Group();
      jNotebookGroup.position.copy(notebookBasePos);
      jNotebookGroup.rotation.y = notebookBaseRotY;
      scene.add(jNotebookGroup);

      const jCover = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.45, 0.016, 0.53)),
        track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }))
      );
      jNotebookGroup.add(jCover);

      const jKhataMat = track(
        new THREE.MeshStandardMaterial({
          map: neighborPaperTex,
          emissiveMap: neighborPaperTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.18,
          roughness: 0.88,
        })
      );
      const jKhata = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.42, 0.014, 0.5)),
        jKhataMat
      );
      jKhata.position.y = 0.017;
      jNotebookGroup.add(jKhata);

      const jSpineCrease = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.012, 0.016, 0.502)),
        track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }))
      );
      jSpineCrease.position.y = 0.018;
      jNotebookGroup.add(jSpineCrease);

      const jFlipPagePivot = new THREE.Group();
      jFlipPagePivot.position.set(0, 0.026, 0);
      jNotebookGroup.add(jFlipPagePivot);

      const jFlipPageMat = track(
        new THREE.MeshStandardMaterial({
          map: neighborPaperTex,
          emissiveMap: neighborPaperTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.2,
          roughness: 0.86,
          side: THREE.DoubleSide,
        })
      );
      const jFlipPage = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.205, 0.49)),
        jFlipPageMat
      );
      jFlipPage.rotation.x = -Math.PI / 2;
      jFlipPage.position.set(0.1025, 0.001, 0);
      jFlipPagePivot.add(jFlipPage);

      // Keep Jubayer separate from classmates so he keeps writing continuously
      scene.add(stuGroup);
      jubayerRig = {
        root: stuGroup,
        torso,
        headGroup,
        rightArmPivot,
        penMesh: jPen,
        notebookGroup: jNotebookGroup,
        notebookBasePos,
        notebookBaseRotY,
        flipPagePivot: jFlipPagePivot,
      };
      return;
    }

    // 3D Desk Nameplate on front edge of every classmate's desk with random male name
    const boyName = randomMaleNames[maleNameCursor++] ?? `BOY ${idx + 1}`;
    const plateOffsetX = dx > 0 ? -0.36 : 0.36;
    const plateRotY = dx < 0 ? 0.35 : dx > 0 ? -0.35 : -0.24;
    const plate = createDeskNameplate(
      boyName,
      dx + plateOffsetX,
      0.77,
      dz - 0.26,
      plateRotY
    );
    classmateNameplates.push({
      name: boyName,
      ctx: plate.nameCtx,
      tex: plate.nameTex,
    });

    // Open filled khata on classmate's desk
    const khata = new THREE.Mesh(stuKhataGeo, stuKhataMat);
    khata.position.set(dx, 0.785, dz + 0.02);
    khata.rotation.y = (idx % 2 === 0 ? 1 : -1) * 0.08;
    scene.add(khata);

    const walkerMap: Record<number, number> = { 2: 0, 5: 1, 7: 2 };
    scene.add(stuGroup);
    const instanceIndex = classmateInstanceCursor++;
    updateClassmateInstances(instanceIndex, dx, 0, dz + 0.46, 0);
    classmates.push({
      root: stuGroup,
      torso,
      headGroup,
      rightArmPivot,
      phaseOffset: idx * 1.37,
      seatX: dx,
      seatZ: dz + 0.46,
      walkerIndex: walkerMap[idx] ?? -1,
      instanceIndex,
    });
  });
  for (let i = 0; i < studentBodyInstances.length; i++) {
    scene.add(studentBodyInstances[i]);
  }

  // Teacher & Player Desk Hero Rigs
  const teacher = createTeacherRig(disposables, contactTex);
  scene.add(teacher.root);

  const playerDesk = createPlayerDeskRig(disposables, woodTex, maxAniso, quality);
  qualityTextures.push(playerDesk.paperTexture, playerDesk.nameplateTexture);
  scene.add(playerDesk.root);

  const updateStudentNames = (rawPlayerName: string, rerollClassmates = false) => {
    const cleanPlayer = sanitizeStudentName(rawPlayerName);
    drawDeskNameplateCanvas(
      playerDesk.nameplateCtx,
      playerDesk.nameplateTexture,
      cleanPlayer || 'YOUR NAME'
    );

    const upperPlayer = cleanPlayer.toUpperCase();
    const hasCollision =
      upperPlayer.length > 0 &&
      classmateNameplates.some((p) => p.name.toUpperCase() === upperPlayer);

    if (rerollClassmates || hasCollision) {
      const freshNames = pickRandomMaleNames(classmateNameplates.length, [
        'JUBAYER',
        cleanPlayer,
      ]);
      classmateNameplates.forEach((plate, i) => {
        plate.name = freshNames[i] ?? plate.name;
        drawDeskNameplateCanvas(plate.ctx, plate.tex, plate.name);
      });
    }
  };

  const confetti = createConfettiPool(scene, disposables);
  confetti.setCount(profile.confettiCount);
  const writingParticles = createWritingParticlePool(
    playerDesk.root,
    disposables
  );
  writingParticles.setCount(profile.writingParticleCount);
  const atmosphereDust = createAtmosphereDust(scene, disposables);
  const paperPlane = createPaperPlaneRig(disposables);
  scene.add(paperPlane);

  const finishMaterials = new Map<THREE.MeshStandardMaterial, { roughness: number; envMapIntensity: number }>();
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial && !finishMaterials.has(material)) {
        finishMaterials.set(material, { roughness: material.roughness, envMapIntensity: material.envMapIntensity });
      }
    }
  });

  let activeTheme = initialTheme;
  let activeQuality = quality;
  const applyTheme = (theme: ClassroomTheme) => {
    activeTheme = theme;
    const palette = CLASSROOM_THEME_PALETTES[theme];
    bgColor.setHex(palette.background);
    fog.color.setHex(palette.fog);
    wallMat.color.setHex(activeQuality === 'low' ? palette.wall : theme === 'classic' ? 0xffffff : palette.wall);
    floorMat.color.setHex(palette.floor);
    otherDeskMat.color.setHex(activeQuality === 'low' ? palette.desks : theme === 'classic' ? 0xffffff : palette.desks);
    hemi.color.setHex(palette.sky);
    hemi.groundColor.setHex(palette.ground);
    keyLight.color.setHex(palette.keyLight);
    boardGlowLight.color.setHex(palette.boardGlow);
    windowGlowMat.color.setHex(theme === 'night' ? 0x7e9fff : theme === 'mint' ? 0xb8f0d8 : 0xb7ddf4);
    windowPoolMat.color.setHex(theme === 'night' ? 0x8ba9ff : theme === 'mint' ? 0xa8e9c2 : 0x8bc6e8);
  };

  const setGraphicsQuality = (nextQuality: GraphicsQuality) => {
    activeQuality = nextQuality;
    const nextProfile = GRAPHICS_QUALITY_PROFILES[nextQuality];
    const hasSurfaceDetail = nextQuality !== 'low';
    const detail = nextQuality === 'high' ? 1 : nextQuality === 'medium' ? 0.55 : 0;
    mediumDetailGroup.visible = nextQuality !== 'low';
    highDetailGroup.visible = nextQuality === 'high';
    highDetailGroup.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).castShadow = nextQuality === 'high';
    });
    podiumLampLight.visible = detail > 0;
    boardGlowLight.visible = detail > 0;
    deskAccentLight.visible = detail > 0;
    doorEscapeLight.visible = detail > 0;
    podiumLampLight.intensity = nextQuality === 'high' ? 3.75 : 2.5;
    boardGlowLight.intensity = nextQuality === 'high' ? 0.9 : 0.5;
    deskAccentLight.intensity = nextQuality === 'high' ? 1.2 : 0.75;
    doorEscapeLight.intensity = nextQuality === 'high' ? 0.75 : 0.45;

    wallMat.map = hasSurfaceDetail ? wallSurfaceTex : null;
    wallMat.bumpMap = hasSurfaceDetail ? wallBump : null;
    wallMat.color.setHex(hasSurfaceDetail ? 0xffffff : 0x252e36);
    wallMat.bumpScale = nextQuality === 'high' ? 0.012 : nextQuality === 'medium' ? 0.007 : 0;
    wallMat.needsUpdate = true;
    floorMat.bumpMap = hasSurfaceDetail ? woodTex.bumpMap : null;
    floorMat.bumpScale = nextQuality === 'high' ? 0.024 : nextQuality === 'medium' ? 0.016 : 0;
    floorMat.needsUpdate = true;
    otherDeskMat.map = hasSurfaceDetail ? woodTex.map : null;
    otherDeskMat.bumpMap = hasSurfaceDetail ? woodTex.bumpMap : null;
    otherDeskMat.bumpScale = nextQuality === 'high' ? 0.016 : nextQuality === 'medium' ? 0.008 : 0;
    otherDeskMat.color.setHex(hasSurfaceDetail ? 0xffffff : 0x76583b);
    otherDeskMat.needsUpdate = true;
    playerDesk.surfaceMat.bumpMap = hasSurfaceDetail ? woodTex.bumpMap : null;
    playerDesk.surfaceMat.bumpScale = nextQuality === 'high' ? 0.02 : nextQuality === 'medium' ? 0.012 : 0;
    playerDesk.surfaceMat.needsUpdate = true;
    let materialIndex = 0;
    for (const [material, original] of finishMaterials) {
      const variation = (materialIndex++ % 5) * 0.018;
      const roughnessScale = nextQuality === 'high'
        ? 0.95 + variation
        : nextQuality === 'medium'
        ? 0.985 + variation * 0.3
        : 1;
      material.roughness = THREE.MathUtils.clamp(original.roughness * roughnessScale, 0.08, 1);
      material.envMapIntensity = original.envMapIntensity * (nextQuality === 'high' ? 1.18 : nextQuality === 'medium' ? 1.03 : 0.8);
    }
    for (let meshIndex = 0; meshIndex < studentBodyInstances.length; meshIndex++) {
      studentBodyInstances[meshIndex].castShadow = !isSoftwareGl && nextProfile.shadows;
    }
    otherDeskInst.castShadow = !isSoftwareGl && nextProfile.shadows;
    chairBackInst.castShadow = !isSoftwareGl && nextProfile.shadows;
    deskApronInst.castShadow = !isSoftwareGl && nextProfile.shadows;
    keyLight.castShadow = !isSoftwareGl && nextProfile.shadows;
    keyLight.shadow.map?.dispose();
    keyLight.shadow.map = null;
    keyLight.shadow.mapSize.set(nextProfile.shadowMapSize, nextProfile.shadowMapSize);
    keyLight.shadow.camera.updateProjectionMatrix();
    keyLight.shadow.radius = nextQuality === 'high' ? 2 : nextQuality === 'medium' ? 3.5 : 0;
    for (const texture of qualityTextures) {
      texture.anisotropy = Math.min(
        renderer.capabilities.getMaxAnisotropy(),
        nextProfile.anisotropy
      );
      texture.needsUpdate = true;
    }
    confetti.setCount(nextProfile.confettiCount);
    writingParticles.setCount(nextProfile.writingParticleCount);
    applyTheme(activeTheme);
  };
  setGraphicsQuality(quality);

  const setTheme = (theme: ClassroomTheme) => applyTheme(theme);

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  if (!jubayerRig) {
    throw new Error('Jubayer rig failed to initialize');
  }

  return {
    scene,
    teacher,
    playerDesk,
    classmates,
    jubayer: jubayerRig,
    doorPivot,
    ceilingFanPivot,
    clockSecondHandPivot,
    boardCtx,
    boardTexture: boardTex,
    neighborPaperCtx: nCtx,
    neighborPaperTexture: neighborPaperTex,
    jubayerNotebookTarget,
    lastBoardSubject: -1,
    paperPlane,
    confetti,
    writingParticles,
    atmosphereDust,
    hemi,
    keyLight,
    podiumLampLight,
    deskAccentLight,
    doorEscapeLight,
    windowGlowMat,
    windowPoolMat,
    corridorGlowMat,
    fog,
    updateStudentNames,
    updateClassmateInstances,
    setGraphicsQuality,
    setTheme,
    dispose,
  };
}
