import type { CharacterAction, CharacterManifest, CharacterStyle, DwellerState, OutfitConfig } from '../types/game';
import { resolvePublicAsset } from '../utils/asset-url';

export const UNIFIED_ACTIONS: readonly CharacterAction[] = [
  'idle',
  'walk',
  'work',
  'attack',
  'hit',
  'downed',
  'happy',
] as const;

export const UNIFIED_ANCHORS = ['hand_r', 'head_top', 'muzzle'] as const;

export interface CharacterProportionProfile {
  style: CharacterStyle;
  label: string;
  targetHeightM: number;
  headRadius: number;
  headScaleY: number;
  neckH: number;
  torsoH: number;
  torsoW: number;
  legLen: number;
  armLen: number;
  shoulderX: number;
  outlineWidth: number;
  eyeScale: number;
}

export const CHARACTER_PROFILES: Record<CharacterStyle, CharacterProportionProfile> = {
  // Stylized Anime Tall (~6.5 head ratio, slender silhouette, crisp cel shading)
  anime: {
    style: 'anime',
    label: '动漫等身',
    targetHeightM: 1.68,
    headRadius: 0.125,
    headScaleY: 1.04,
    neckH: 0.065,
    torsoH: 0.44,
    torsoW: 0.132,
    legLen: 0.74,
    armLen: 0.50,
    shoulderX: 0.185,
    outlineWidth: 0.011,
    eyeScale: 1.0,
  },
  // Super-Deformed Chibi (~2.5 head ratio, expressive big head, compact limbs)
  chibi: {
    style: 'chibi',
    label: 'Q版 2.5头身',
    targetHeightM: 1.32,
    headRadius: 0.255,
    headScaleY: 0.96,
    neckH: 0.03,
    torsoH: 0.30,
    torsoW: 0.148,
    legLen: 0.36,
    armLen: 0.30,
    shoulderX: 0.195,
    outlineWidth: 0.014,
    eyeScale: 1.35,
  },
};

export interface StylizedBuildOptions {
  style: CharacterStyle;
  outfit: OutfitConfig;
  showOutlines: boolean;
  weaponId?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ThreeLike = any;

let cachedToonRamp: unknown = null;
let sharedOutlineMat: unknown = null;
const faceTexCache = new Map<string, unknown>();
const faceMatCache = new Map<string, unknown>();
const toonMatCache = new Map<string, unknown>();
const charGeoCache = new Map<string, unknown>();

/** Shared toon ramp & canvas face textures that must not be disposed per-actor */
export function getSharedToonTextures(): unknown[] {
  const out: unknown[] = [];
  if (cachedToonRamp) out.push(cachedToonRamp);
  for (const tex of faceTexCache.values()) {
    if (tex) out.push(tex);
  }
  return out;
}

/** Shared geometries, materials, and textures for stylized dwellers */
export function getSharedCharacterAssets(): { geos: unknown[]; mats: unknown[]; texs: unknown[] } {
  const mats: unknown[] = [];
  if (sharedOutlineMat) mats.push(sharedOutlineMat);
  for (const m of toonMatCache.values()) if (m) mats.push(m);
  for (const m of faceMatCache.values()) if (m) mats.push(m);
  return {
    geos: Array.from(charGeoCache.values()),
    mats,
    texs: getSharedToonTextures(),
  };
}

/** Reserved dual-ratio GLB / Spine manifest slots for flagship characters */
export const CHARACTER_MANIFEST_SLOTS: Record<string, CharacterManifest> = {
  seele: {
    id: 'seele',
    displayName: '希儿',
    rigProfile: 'anime',
    renderMode: 'spine2d',
    fpsFallback: 'procedural3d',
    assets: {
      spineAtlas: resolvePublicAsset('assets/spine/SeeleSpine01.atlas'),
      spineSkel: resolvePublicAsset('assets/spine/SeeleSpine01.skel'),
      animeGlb: resolvePublicAsset('assets/models/seele_anime.glb'),
      chibiGlb: resolvePublicAsset('assets/models/seele_chibi.glb'),
    },
  },
  dark_seele: {
    id: 'dark_seele',
    displayName: '黑希儿',
    rigProfile: 'anime',
    renderMode: 'spine2d',
    fpsFallback: 'procedural3d',
    assets: {
      spineAtlas: resolvePublicAsset('assets/spine/SeeleSpine03.atlas'),
      spineSkel: resolvePublicAsset('assets/spine/SeeleSpine03.skel'),
      animeGlb: resolvePublicAsset('assets/models/dark_seele_anime.glb'),
      chibiGlb: resolvePublicAsset('assets/models/dark_seele_chibi.glb'),
    },
  },
  ellen: {
    id: 'ellen',
    displayName: '艾莲',
    rigProfile: 'anime',
    renderMode: 'procedural3d',
    fpsFallback: 'procedural3d',
    assets: {
      animeGlb: resolvePublicAsset('assets/models/ellen_anime.glb'),
      chibiGlb: resolvePublicAsset('assets/models/ellen_chibi.glb'),
    },
  },
  yuuka: {
    id: 'yuuka',
    displayName: '优香',
    rigProfile: 'chibi',
    renderMode: 'gltf3d',
    fpsFallback: 'gltf3d',
    assets: {
      chibiGlb: resolvePublicAsset('assets/models/Yuuka.glb'),
    },
  },
};

/** 3-band crisp anime cel-shading gradient ramp (NearestFilter for clean shadow step) */
export function getToonRampTexture(THREE: ThreeLike) {
  if (cachedToonRamp) return cachedToonRamp;
  const data = new Uint8Array([
    108, 108, 108, 255, // crisp shadow band
    196, 196, 196, 255, // mid tone band
    255, 255, 255, 255, // highlight band
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedToonRamp = tex;
  return tex;
}

function createAnimeFaceTexture(
  THREE: ThreeLike,
  opts: { key: string; skin: string; eyeColor: string; blush: string; mouthType: 'smile' | 'cool' | 'cat'; eyeScale: number },
) {
  const cached = faceTexCache.get(opts.key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const c = canvas.getContext('2d')!;

  // Base anime skin fill
  c.fillStyle = opts.skin;
  c.fillRect(0, 0, 256, 256);

  // Subtle forehead warmth gradient
  const fg = c.createLinearGradient(0, 0, 0, 256);
  fg.addColorStop(0, 'rgba(255,215,190,0.22)');
  fg.addColorStop(0.75, 'rgba(255,255,255,0)');
  fg.addColorStop(1, 'rgba(210,140,110,0.18)');
  c.fillStyle = fg;
  c.fillRect(0, 0, 256, 256);

  // Soft anime blush cheeks
  c.fillStyle = opts.blush;
  c.beginPath();
  c.ellipse(72, 166, 24, 11, 0, 0, Math.PI * 2);
  c.ellipse(184, 166, 24, 11, 0, 0, Math.PI * 2);
  c.fill();

  const drawEye = (cx: number, cy: number, flip: number) => {
    const sc = opts.eyeScale;
    const rx = 20 * sc;
    const ry = 26 * sc;

    // Crisp dark upper eyelash arch
    c.fillStyle = '#18181b';
    c.beginPath();
    c.ellipse(cx, cy - 3 * sc, rx + 4, ry * 0.96, 0, Math.PI * 1.04, Math.PI * 1.96);
    c.lineTo(cx + (rx + 7) * flip, cy - 8 * sc);
    c.closePath();
    c.fill();

    // Sclera
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.ellipse(cx, cy + 2, rx, ry * 0.88, 0, 0, Math.PI * 2);
    c.fill();

    // Stylized iris with vertical anime gradient
    const ig = c.createLinearGradient(cx, cy - ry * 0.65, cx, cy + ry * 0.72);
    ig.addColorStop(0, '#0f172a');
    ig.addColorStop(0.45, opts.eyeColor);
    ig.addColorStop(1, '#f0f9ff');
    c.fillStyle = ig;
    c.beginPath();
    c.ellipse(cx, cy + 3, rx * 0.78, ry * 0.74, 0, 0, Math.PI * 2);
    c.fill();

    // Pupil
    c.fillStyle = '#09090b';
    c.beginPath();
    c.ellipse(cx, cy + 2, rx * 0.34, ry * 0.34, 0, 0, Math.PI * 2);
    c.fill();

    // Dual crisp anime specular highlights
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(cx - 5 * sc, cy - 6 * sc, 6.2 * sc, 0, Math.PI * 2);
    c.arc(cx + 6 * sc, cy + 7 * sc, 3.0 * sc, 0, Math.PI * 2);
    c.fill();

    // Brows
    c.strokeStyle = '#1f2937';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(cx - 16 * sc, cy - ry - 11);
    c.quadraticCurveTo(cx, cy - ry - 18, cx + 16 * sc, cy - ry - 10);
    c.stroke();
  };

  drawEye(84, 130, -1);
  drawEye(172, 130, 1);

  // Cute tiny nose dot
  c.fillStyle = 'rgba(180,105,85,0.45)';
  c.beginPath();
  c.arc(128, 162, 2.8, 0, Math.PI * 2);
  c.fill();

  // Expressive mouth
  c.strokeStyle = '#7c2d12';
  c.lineWidth = 3.5;
  c.lineCap = 'round';
  c.beginPath();
  if (opts.mouthType === 'cat') {
    c.moveTo(112, 186);
    c.quadraticCurveTo(120, 194, 128, 186);
    c.quadraticCurveTo(136, 194, 144, 186);
  } else if (opts.mouthType === 'cool') {
    c.moveTo(116, 189);
    c.quadraticCurveTo(128, 187, 140, 189);
  } else {
    c.moveTo(113, 186);
    c.quadraticCurveTo(128, 200, 143, 186);
  }
  c.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  faceTexCache.set(opts.key, tex);
  return tex;
}

function getSharedOutlineMat(THREE: ThreeLike): ThreeLike {
  if (!sharedOutlineMat) {
    sharedOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x111827,
      side: THREE.BackSide,
    });
  }
  return sharedOutlineMat;
}

function getCachedCharGeo(key: string, factory: () => ThreeLike): ThreeLike {
  let g = charGeoCache.get(key);
  if (!g) {
    g = factory();
    charGeoCache.set(key, g);
  }
  return g;
}

function addOutlineMesh(THREE: ThreeLike, mesh: ThreeLike, scaleFactor: number, visible: boolean) {
  const outline = new THREE.Mesh(mesh.geometry, getSharedOutlineMat(THREE));
  outline.scale.setScalar(scaleFactor);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData = { isOutline: true };
  outline.visible = visible;
  mesh.add(outline);
  return outline;
}

export function setOutlinesVisible(root: ThreeLike, visible: boolean): void {
  if (!root || typeof root.traverse !== 'function') return;
  root.traverse((obj: ThreeLike) => {
    if (obj.userData?.isOutline) {
      obj.visible = visible;
    }
  });
}

function buildWeaponProp(THREE: ThreeLike, weaponId: string, toonMat: (c: string) => ThreeLike, scale: number) {
  const grp = new THREE.Group();
  grp.name = 'weapon_prop';
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';

  if (weaponId === 'seele_scythe') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.05 * scale, 8), toonMat('#312e81'));
    shaft.rotation.x = Math.PI * 0.42;
    shaft.position.set(0, 0.05, 0.14);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16 * scale, 0.44 * scale), toonMat('#38bdf8'));
    blade.position.set(0, 0.42 * scale, 0.34 * scale);
    blade.rotation.x = -0.35;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.09 * scale, 0.24 * scale), toonMat('#a855f7'));
    wing.position.set(0, 0.34 * scale, 0.24 * scale);
    muzzle.position.set(0, 0.42 * scale, 0.56 * scale);
    grp.add(shaft, blade, wing, muzzle);
  } else if (weaponId === 'dark_seele_claw') {
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.07 * scale, 0.07 * scale, 0.12 * scale), toonMat('#18181b'));
    cuff.position.set(0, 0, 0.06 * scale);
    for (let i = -1; i <= 1; i++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.018 * scale, 0.34 * scale, 6), toonMat('#ef4444'));
      claw.rotation.x = Math.PI * 0.5;
      claw.position.set(i * 0.032 * scale, 0.01, 0.26 * scale);
      grp.add(claw);
    }
    muzzle.position.set(0, 0.01, 0.44 * scale);
    grp.add(cuff, muzzle);
  } else if (weaponId === 'ellen_shears') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52 * scale, 8), toonMat('#dc2626'));
    handle.rotation.x = Math.PI * 0.5;
    handle.position.set(0, 0, 0.12);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.09 * scale, 0.52 * scale), toonMat('#e2e8f0'));
    b1.position.set(0, 0.04, 0.36 * scale);
    b1.rotation.x = -0.14;
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.09 * scale, 0.52 * scale), toonMat('#cbd5e1'));
    b2.position.set(0, -0.04, 0.36 * scale);
    b2.rotation.x = 0.14;
    muzzle.position.set(0, 0, 0.62 * scale);
    grp.add(handle, b1, b2, muzzle);
  } else if (weaponId === 'laser' || weaponId === 'plasma') {
    const bodyCol = weaponId === 'plasma' ? '#22c55e' : '#38bdf8';
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.34 * scale), toonMat('#334155'));
    body.position.set(0, 0, 0.14 * scale);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.22 * scale, 8), toonMat(bodyCol));
    core.rotation.x = Math.PI * 0.5;
    core.position.set(0, 0.02, 0.24 * scale);
    muzzle.position.set(0, 0.02, 0.36 * scale);
    grp.add(body, core, muzzle);
  } else if (weaponId === 'hammer') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62 * scale, 8), toonMat('#78350f'));
    shaft.rotation.x = Math.PI * 0.45;
    shaft.position.set(0, 0, 0.18 * scale);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.16 * scale, 0.22 * scale), toonMat('#f59e0b'));
    head.position.set(0, 0.04, 0.44 * scale);
    muzzle.position.set(0, 0.04, 0.56 * scale);
    grp.add(shaft, head, muzzle);
  } else if (weaponId === 'pistol' || weaponId === 'shotgun') {
    const len = weaponId === 'shotgun' ? 0.38 : 0.22;
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.075, len * scale), toonMat('#1f2937'));
    gun.position.set(0, 0.01, len * 0.45 * scale);
    muzzle.position.set(0, 0.01, len * scale);
    grp.add(gun, muzzle);
  } else {
    muzzle.position.set(0, 0, 0.1);
    grp.add(muzzle);
  }
  return grp;
}

/**
 * Builds a stylized Anime / Chibi cel-shaded 3D dweller (MeshToonMaterial +
 * expressive canvas face + layered hair + inverted-hull outlines + weapon mount).
 * Bottom-center pivot sits strictly at y = 0.
 */
export function buildStylizedDweller3D(THREE: ThreeLike, d: Partial<DwellerState> & Record<string, unknown>, opts: StylizedBuildOptions) {
  const prof = CHARACTER_PROFILES[opts.style] || CHARACTER_PROFILES.anime;
  const ramp = getToonRampTexture(THREE);
  const mkToon = (color: string | number, extra: Record<string, unknown> = {}) => {
    const extraKeys = Object.keys(extra);
    if (extraKeys.length === 0) {
      const cKey = String(color);
      let mat = toonMatCache.get(cKey);
      if (!mat) {
        mat = new THREE.MeshToonMaterial({ color, gradientMap: ramp });
        toonMatCache.set(cKey, mat);
      }
      return mat;
    }
    return new THREE.MeshToonMaterial(Object.assign({ color, gradientMap: ramp }, extra));
  };
  const boxG = (w: number, h: number, dp: number) =>
    getCachedCharGeo(`box:${w.toFixed(4)}:${h.toFixed(4)}:${dp.toFixed(4)}`, () => new THREE.BoxGeometry(w, h, dp));
  const cylG = (rt: number, rb: number, h: number, seg: number) =>
    getCachedCharGeo(`cyl:${rt.toFixed(4)}:${rb.toFixed(4)}:${h.toFixed(4)}:${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  const sphG = (r: number, ws: number, hs: number, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) =>
    getCachedCharGeo(
      `sph:${r.toFixed(4)}:${ws}:${hs}:${ps.toFixed(3)}:${pl.toFixed(3)}:${ts.toFixed(3)}:${tl.toFixed(3)}`,
      () => new THREE.SphereGeometry(r, ws, hs, ps, pl, ts, tl),
    );
  const planeG = (w: number, h: number) =>
    getCachedCharGeo(`pln:${w.toFixed(4)}:${h.toFixed(4)}`, () => new THREE.PlaneGeometry(w, h));
  const coneG = (r: number, h: number, seg: number) =>
    getCachedCharGeo(`con:${r.toFixed(4)}:${h.toFixed(4)}:${seg}`, () => new THREE.ConeGeometry(r, h, seg));

  const isDarkSeele = d.uniqueLook === 'dark_seele' || d.name === '黑希儿';
  const isSeele = !isDarkSeele && (d.uniqueLook === 'seele' || d.name === '希儿');
  const seeleForm = isSeele ? (d.seeleForm === '02' || d.seeleForm === '04' ? d.seeleForm : '01') : '01';
  const isEllen = d.uniqueLook === 'ellen' || d.name === '艾莲';

  const skinColor = isDarkSeele ? '#fce8e4' : isSeele ? '#fdece4' : isEllen ? '#fae5dc' : String(d.skin || '#f6d5b8');
  const hairColor = isDarkSeele
    ? '#1f1722'
    : isSeele
      ? (seeleForm === '04' ? '#6366a8' : seeleForm === '02' ? '#1e2949' : '#1e1b4b')
      : isEllen
        ? '#1c1917'
        : String(d.hair || '#3b2416');
  const suitColor = isDarkSeele
    ? '#18181b'
    : isSeele
      ? (seeleForm === '02' ? '#e2e8f0' : seeleForm === '04' ? '#cbd5f5' : '#312e81')
      : isEllen
        ? '#18181b'
        : opts.outfit.color || '#1d4ed8';
  const stripeColor = isDarkSeele
    ? '#e11d48'
    : isSeele
      ? (seeleForm === '02' ? '#2563eb' : seeleForm === '04' ? '#60a5fa' : '#38bdf8')
      : isEllen
        ? '#ef4444'
        : opts.outfit.stripe || '#facc15';
  const eyeColor = isDarkSeele
    ? '#ef4444'
    : isSeele
      ? (seeleForm === '02' ? '#2563eb' : seeleForm === '04' ? '#93c5fd' : '#6366f1')
      : isEllen
        ? '#dc2626'
        : (d.gender === 'F' ? '#0ea5e9' : '#334155');
  const mouthType: 'smile' | 'cool' | 'cat' = isDarkSeele ? 'cat' : isEllen ? 'cool' : isSeele ? 'smile' : (d.id && Number(d.id) % 3 === 0 ? 'cat' : 'smile');

  const skinMat = mkToon(skinColor);
  const hairMat = mkToon(hairColor);
  const suitMat = mkToon(suitColor);
  const stripeMat = mkToon(stripeColor);
  const bootMat = mkToon('#1f2937');
  const whiteMat = mkToon('#f8fafc');

  const g = new THREE.Group();
  const addMesh = (
    parent: ThreeLike,
    geo: ThreeLike,
    mat: ThreeLike,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = 1,
    sz = 1,
    outlineScale = 1.07,
    castShadow = true,
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = castShadow;
    m.receiveShadow = false;
    if (outlineScale > 1) {
      addOutlineMesh(THREE, m, outlineScale, opts.showOutlines);
    }
    parent.add(m);
    return m;
  };

  // --- Legs (pivot at hip y = legLen) ---
  const hipY = prof.legLen;
  const legSpread = prof.style === 'chibi' ? 0.072 : 0.082;
  const thighR = prof.style === 'chibi' ? 0.056 : 0.052;
  const legHalf = prof.legLen * 0.5;

  const makeLeg = (lx: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, hipY, 0);
    addMesh(pivot, cylG(thighR, thighR * 0.85, prof.legLen * 0.72, 12), suitMat, 0, -prof.legLen * 0.36, 0, 1, 1, 1, 1.08, true);
    // Cute rounded boots flush at bottom (y = -hipY => world y = 0)
    addMesh(pivot, cylG(thighR * 0.9, thighR * 1.02, prof.legLen * 0.28, 12), bootMat, 0, -prof.legLen * 0.84, 0.012, 1.04, 1, 1.25, 1.09, false);
    addMesh(pivot, sphG(thighR * 0.92, 10, 8), bootMat, 0, -hipY + 0.036, 0.055, 1.0, 0.72, 1.1, 1.08, false);
    return pivot;
  };
  const legLPivot = makeLeg(-legSpread);
  const legRPivot = makeLeg(legSpread);

  // --- Torso ---
  const torsoY = hipY + prof.torsoH * 0.5;
  addMesh(
    g,
    cylG(prof.torsoW * 0.96, prof.torsoW * 0.82, prof.torsoH, 14),
    suitMat,
    0,
    torsoY,
    0,
    1.08,
    1,
    0.76,
    1.07,
    true,
  );
  // Vault / Maid / Seele chest stripe & collar trim
  addMesh(
    g,
    boxG(prof.torsoW * 0.42, prof.torsoH * 0.9, prof.torsoW * 1.38),
    isEllen ? whiteMat : stripeMat,
    0,
    torsoY + 0.01,
    0.018,
    1,
    1,
    1,
    1.05,
    false,
  );
  addMesh(
    g,
    cylG(prof.torsoW * 0.98, prof.torsoW * 0.98, 0.042, 14),
    bootMat,
    0,
    hipY + 0.035,
    0,
    1.1,
    1,
    0.82,
    1.06,
    false,
  );

  // Skirt accent for Ellen / Seele / Dark Seele
  if (isEllen || isSeele || isDarkSeele) {
    addMesh(
      g,
      cylG(prof.torsoW * 0.96, prof.torsoW * 1.56, prof.style === 'chibi' ? 0.16 : 0.24, 16),
      suitMat,
      0,
      hipY - 0.02,
      0,
      1.06,
      1,
      0.92,
      1.06,
      true,
    );
  }
  // Ellen's iconic stylized red-tipped shark tail
  if (isEllen) {
    const tail = addMesh(
      g,
      coneG(0.068, prof.style === 'chibi' ? 0.34 : 0.48, 10),
      mkToon('#dc2626'),
      0,
      hipY + 0.02,
      -0.22,
      0.7,
      1,
      1.1,
      1.08,
      false,
    );
    tail.rotation.x = -Math.PI * 0.42;
  }

  // --- Arms + unified `hand_r` anchor ---
  const shoulderY = hipY + prof.torsoH - 0.045;
  const armR = prof.style === 'chibi' ? 0.042 : 0.036;
  const makeArm = (sx: number, side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx, shoulderY, 0);
    addMesh(pivot, sphG(armR * 1.15, 10, 8), suitMat, 0, 0, 0, 1, 1, 1, 1.09, false);
    addMesh(pivot, cylG(armR, armR * 0.85, prof.armLen * 0.82, 10), suitMat, side * 0.014, -prof.armLen * 0.42, 0, 1, 1, 1, 1.09, false);
    addMesh(pivot, sphG(armR * 0.95, 10, 8), skinMat, side * 0.02, -prof.armLen * 0.86, 0, 1, 1.08, 0.9, 1.09, false);
    return pivot;
  };
  const armLPivot = makeArm(-prof.shoulderX, -1);
  const armRPivot = makeArm(prof.shoulderX, 1);

  const handR = new THREE.Object3D();
  handR.name = 'hand_r';
  handR.position.set(0.022, -prof.armLen * 0.84, 0.04);
  const weaponId = opts.weaponId || String(d.weapon || 'fist');
  if (weaponId && weaponId !== 'fist') {
    const prop = buildWeaponProp(THREE, weaponId, mkToon, prof.style === 'chibi' ? 0.82 : 1.0);
    handR.add(prop);
  }
  armRPivot.add(handR);

  // --- Neck + Expressive Anime Head Group ---
  const neckY = hipY + prof.torsoH + prof.neckH * 0.5;
  addMesh(g, cylG(prof.headRadius * 0.34, prof.headRadius * 0.42, prof.neckH + 0.02, 10), skinMat, 0, neckY, 0, 1, 1, 1, 1.06, false);

  const headGroup = new THREE.Group();
  const headY = hipY + prof.torsoH + prof.neckH + prof.headRadius * prof.headScaleY * 0.88;
  headGroup.position.set(0, headY, 0);

  const headMesh = addMesh(
    headGroup,
    sphG(prof.headRadius, 20, 16),
    skinMat,
    0,
    0,
    0,
    1.0,
    prof.headScaleY,
    0.94,
    1.055,
    true,
  );
  // Subtle forward-facing anime face decal plane wrapped smoothly on front sphere
  const faceKey = isDarkSeele ? 'dark_seele' : isSeele ? `seele_${seeleForm}` : isEllen ? 'ellen' : String(d.gender || 'M');
  const fullFaceKey = `${prof.style}:${faceKey}:${skinColor}:${mouthType}`;
  const faceTex = createAnimeFaceTexture(THREE, {
    key: fullFaceKey,
    skin: skinColor,
    eyeColor,
    blush: prof.style === 'chibi' ? 'rgba(251,113,133,0.45)' : 'rgba(251,113,133,0.28)',
    mouthType,
    eyeScale: prof.eyeScale,
  });
  let faceMat = faceMatCache.get(fullFaceKey) as ThreeLike;
  if (!faceMat) {
    faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: false });
    faceMatCache.set(fullFaceKey, faceMat);
  }
  const faceDisc = new THREE.Mesh(
    planeG(prof.headRadius * 1.46, prof.headRadius * 1.38),
    faceMat,
  );
  faceDisc.position.set(0, -prof.headRadius * 0.02, prof.headRadius * 0.86);
  headGroup.add(faceDisc);
  void headMesh;

  // Stylized layered anime hair (crown cap + back volume + side locks + front bangs)
  const hr = prof.headRadius;
  addMesh(headGroup, sphG(hr * 1.09, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat, 0, hr * 0.08, -hr * 0.06, 1.03, prof.headScaleY * 1.04, 1.02, 1.06, false);
  addMesh(headGroup, sphG(hr * 1.06, 14, 12), hairMat, 0, -hr * 0.14, -hr * 0.34, 1.04, 1.02, 0.82, 1.06, false);
  // Long flowing back hair for Seele form '04' (Herrscher of Rebirth dress)
  if (isSeele && seeleForm === '04') {
    addMesh(headGroup, boxG(hr * 1.85, hr * 2.55, hr * 0.55), hairMat, 0, -hr * 1.15, -hr * 0.62, 1, 1, 1, 1.06, false);
  }
  // Side locks framing face
  addMesh(headGroup, boxG(hr * 0.32, hr * 1.12, hr * 0.44), hairMat, -hr * 0.88, -hr * 0.24, hr * 0.24, 1, 1, 1, 1.07, false);
  addMesh(headGroup, boxG(hr * 0.32, hr * 1.12, hr * 0.44), hairMat, hr * 0.88, -hr * 0.24, hr * 0.24, 1, 1, 1, 1.07, false);
  // Front swept bangs above eyes
  addMesh(headGroup, boxG(hr * 1.48, hr * 0.42, hr * 0.34), hairMat, 0, hr * 0.48, hr * 0.78, 1, 1, 1, 1.05, false);

  // Signature character hair ornaments
  if (isDarkSeele) {
    // Dark crimson flower ornament with glowing red core
    addMesh(headGroup, sphG(hr * 0.32, 10, 8), mkToon('#1f2937'), -hr * 0.78, hr * 0.72, hr * 0.42, 1.1, 1.0, 0.55, 1.08, false);
    addMesh(headGroup, sphG(hr * 0.16, 8, 8), mkToon('#ef4444'), -hr * 0.78, hr * 0.72, hr * 0.56, 1, 1, 0.7, 1.0, false);
  } else if (isSeele && seeleForm === '02') {
    // Silver-white flower clip for White Seele
    addMesh(headGroup, sphG(hr * 0.32, 10, 8), mkToon('#e2e8f0'), hr * 0.78, hr * 0.72, hr * 0.42, 1.1, 1.0, 0.55, 1.07, false);
    addMesh(headGroup, sphG(hr * 0.14, 8, 8), mkToon('#3b82f6'), hr * 0.78, hr * 0.72, hr * 0.56, 1, 1, 0.7, 1.0, false);
  } else if (isSeele && seeleForm === '04') {
    // Ice-blue floral crown / crystal branch for Rebirth Seele
    addMesh(headGroup, sphG(hr * 0.34, 10, 8), mkToon('#7dd3fc'), -hr * 0.72, hr * 0.82, hr * 0.38, 1.2, 0.95, 0.65, 1.07, false);
    const branch = addMesh(headGroup, boxG(hr * 0.16, hr * 0.95, hr * 0.16), mkToon('#e0f2fe'), -hr * 0.88, hr * 1.18, hr * 0.25, 1, 1, 1, 1.06, false);
    branch.rotation.z = 0.48;
  } else if (isSeele) {
    const clipMat = mkToon('#38bdf8');
    const wingA = addMesh(headGroup, boxG(hr * 0.46, hr * 0.28, hr * 0.12), clipMat, -hr * 0.72, hr * 0.78, hr * 0.42, 1, 1, 1, 1.08, false);
    wingA.rotation.z = 0.4;
    const wingB = addMesh(headGroup, boxG(hr * 0.42, hr * 0.24, hr * 0.12), mkToon('#a855f7'), -hr * 0.92, hr * 0.62, hr * 0.42, 1, 1, 1, 1.08, false);
    wingB.rotation.z = -0.35;
  } else if (isEllen) {
    const ribMat = mkToon('#dc2626');
    addMesh(headGroup, boxG(hr * 1.15, hr * 0.24, hr * 0.22), ribMat, 0, hr * 0.92, hr * 0.24, 1, 1, 1, 1.08, false);
    const maidFrill = addMesh(headGroup, boxG(hr * 1.38, hr * 0.14, hr * 0.18), whiteMat, 0, hr * 0.76, hr * 0.48, 1, 1, 1, 1.06, false);
    void maidFrill;
  }

  // Unified `head_top` anchor (for HP bar, speech bubble, downed badge)
  const headTop = new THREE.Object3D();
  headTop.name = 'head_top';
  headTop.position.set(0, headY + hr * prof.headScaleY * 1.05 + 0.08, 0);

  g.add(legLPivot, legRPivot, armLPivot, armRPivot, headGroup, headTop);
  g.userData = {
    legLPivot,
    legRPivot,
    armLPivot,
    armRPivot,
    headGroup,
    handR,
    headTop,
    isCustomGLB: false,
    characterStyle: prof.style,
    outfitKey: String(d.outfit || 'vault'),
    weaponKey: weaponId,
  };
  void legHalf;
  return g;
}
