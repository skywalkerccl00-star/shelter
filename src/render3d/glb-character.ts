import { SkeletonUtils } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterAction } from '../types/game';
import { resolvePublicAsset } from '../utils/asset-url';

export const YUUKA_MODEL_URL = resolvePublicAsset('assets/models/Yuuka.glb');
export const ZOMBIE_MODEL_URL = resolvePublicAsset('assets/models/zombie.glb');

const YUUKA_ANIM_PRIORITIES: Record<CharacterAction, readonly string[]> = {
  idle: ['Cafe_Idle', 'Normal_Idle', 'Formation_Idle', 'Stand_Idle'],
  walk: ['Cafe_Walk', 'Move_Ing'],
  work: ['Public01', 'Normal_Idle', 'Cafe_Idle'],
  attack: ['Normal_Attack_Ing', 'Stand_Attack_Ing', 'Normal_Attack_Start', 'Exs'],
  hit: ['Vital_Panic', 'Normal_Reload'],
  downed: ['Vital_Dying_Ing', 'Vital_Death', 'Vital_Retreat'],
  happy: ['Victory_Start', 'Cafe_Reaction', 'Victory_End'],
};

/** Pure helper: picks the best available skeletal animation clip name for a Vault 42 action */
export function pickYuukaAnimName(action: CharacterAction, availableNames: readonly string[]): string | null {
  if (!availableNames.length) return null;
  const set = new Set(availableNames);
  const candidates = YUUKA_ANIM_PRIORITIES[action] || YUUKA_ANIM_PRIORITIES.idle;
  for (const name of candidates) {
    if (set.has(name)) return name;
  }
  if (set.has('Cafe_Idle')) return 'Cafe_Idle';
  return availableNames[0] || null;
}

export interface RoomWalkBounds3D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface RoomWanderState3D {
  roomId: number | null;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  mode: 'walk' | 'idle' | 'work' | 'happy';
  timer: number;
  speed: number;
  initialized: boolean;
}

export function createRoomWanderState3D(roomId: number | null = null): RoomWanderState3D {
  return {
    roomId,
    x: 0,
    z: 0,
    targetX: 0,
    targetZ: 0,
    yaw: 0,
    mode: 'walk',
    timer: 0,
    speed: 0.78,
    initialized: false,
  };
}

function clampVal(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function pickNextWaypoint(
  bounds: RoomWalkBounds3D,
  curX: number,
  curZ: number,
  rand: () => number,
): { x: number; z: number } {
  const spanX = Math.max(0.05, bounds.maxX - bounds.minX);
  const spanZ = Math.max(0.05, bounds.maxZ - bounds.minZ);
  let bestX = bounds.minX + rand() * spanX;
  let bestZ = bounds.minZ + rand() * spanZ;
  let bestDist = Math.hypot(bestX - curX, bestZ - curZ);
  for (let i = 0; i < 4 && bestDist < 0.72; i++) {
    const cx = bounds.minX + rand() * spanX;
    const cz = bounds.minZ + rand() * spanZ;
    const d = Math.hypot(cx - curX, cz - curZ);
    if (d > bestDist) {
      bestX = cx;
      bestZ = cz;
      bestDist = d;
    }
  }
  return { x: bestX, z: bestZ };
}

function wrapAngleRad(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function turnTowardRad(current: number, target: number, alpha: number): number {
  return wrapAngleRad(current + wrapAngleRad(target - current) * alpha);
}

/**
 * Pure 3D floor-plane room wandering controller.
 * Moves smoothly across BOTH X and Z inside room bounds at constant walking speed,
 * turns smoothly toward the movement vector while walking, and smoothly turns back
 * to face the player camera (yaw = 0) when paused or in non-walk states.
 */
export function stepRoomWander3D(
  w: RoomWanderState3D,
  roomId: number | null,
  bounds: RoomWalkBounds3D,
  dt: number,
  opts: { downed?: boolean; incident?: boolean; rand?: () => number } = {},
): CharacterAction {
  const rand = opts.rand || Math.random;
  const stepDt = clampVal(dt, 0, 0.1);
  const idleTurnAlpha = Math.min(1, stepDt * 7.5);

  if (!w.initialized || w.roomId !== roomId) {
    w.roomId = roomId;
    w.x = (bounds.minX + bounds.maxX) * 0.5 + (rand() - 0.5) * Math.min(0.6, (bounds.maxX - bounds.minX) * 0.4);
    w.z = (bounds.minZ + bounds.maxZ) * 0.5 + (rand() - 0.5) * Math.min(0.4, (bounds.maxZ - bounds.minZ) * 0.4);
    w.x = clampVal(w.x, bounds.minX, bounds.maxX);
    w.z = clampVal(w.z, bounds.minZ, bounds.maxZ);
    const wp = pickNextWaypoint(bounds, w.x, w.z, rand);
    w.targetX = wp.x;
    w.targetZ = wp.z;
    w.yaw = Math.atan2(w.targetX - w.x, w.targetZ - w.z);
    w.mode = 'walk';
    w.timer = 6.0;
    w.initialized = true;
  }

  // Clamp inside current room bounds in case room layout resized
  w.x = clampVal(w.x, bounds.minX, bounds.maxX);
  w.z = clampVal(w.z, bounds.minZ, bounds.maxZ);
  w.targetX = clampVal(w.targetX, bounds.minX, bounds.maxX);
  w.targetZ = clampVal(w.targetZ, bounds.minZ, bounds.maxZ);

  if (opts.downed) return 'downed';
  if (opts.incident) {
    w.yaw = turnTowardRad(w.yaw, 0, idleTurnAlpha);
    return 'attack';
  }

  if (w.mode === 'walk') {
    const dx = w.targetX - w.x;
    const dz = w.targetZ - w.z;
    const dist = Math.hypot(dx, dz);
    w.timer -= stepDt;
    if (dist <= 0.08 || w.timer <= 0) {
      // Arrived: pause naturally, begin turning toward front camera, then pick next waypoint
      const r = rand();
      if (r < 0.65) {
        w.mode = 'idle';
        w.timer = 0.9 + rand() * 1.4;
      } else if (r < 0.88) {
        w.mode = 'work';
        w.timer = 1.6 + rand() * 1.4;
      } else {
        w.mode = 'happy';
        w.timer = 1.8 + rand() * 1.0;
      }
      w.yaw = turnTowardRad(w.yaw, 0, idleTurnAlpha);
      return w.mode;
    }
    const move = Math.min(dist, w.speed * stepDt);
    w.x = clampVal(w.x + (dx / dist) * move, bounds.minX, bounds.maxX);
    w.z = clampVal(w.z + (dz / dist) * move, bounds.minZ, bounds.maxZ);
    const wantYaw = Math.atan2(dx, dz);
    w.yaw = turnTowardRad(w.yaw, wantYaw, Math.min(1, stepDt * 9.0));
    return 'walk';
  }

  // Non-walking states (idle / work / happy): smoothly face the player camera (0 rad)
  w.yaw = turnTowardRad(w.yaw, 0, idleTurnAlpha);
  w.timer -= stepDt;
  if (w.timer <= 0) {
    const wp = pickNextWaypoint(bounds, w.x, w.z, rand);
    w.targetX = wp.x;
    w.targetZ = wp.z;
    w.mode = 'walk';
    w.timer = 6.5;
    return 'walk';
  }
  return w.mode;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ThreeLike = any;

export interface GLBCharacterTemplate {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  scene: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  animations: any[];
  animNames: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  clipMap: Map<string, any>;
  baseScale: number;
  height: number;
}

export interface GLBActorInstance {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  root: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  mixer: any;
  currentAction: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  actions: Map<string, any>;
  dispose: () => void;
}

export type ZombieVariant = 'raider' | 'raider_elite' | 'roach' | 'walker' | 'runner' | 'brute' | 'alpha';

export interface ZombieActorInstance {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  root: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  headNode: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  armL: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  armR: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  legL: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  legR: any;
  fromGlb: boolean;
  variant: ZombieVariant;
  dispose: () => void;
}

/**
 * Computes true animated world-space bounding box for SkinnedMesh + Mesh in Three.js r128
 * (Box3.setFromObject ignores skeletal skinning in r128, which caused Yuuka to float).
 */
function measureAnimatedBodyBounds(THREE: ThreeLike, root: ThreeLike): { bodyBox: ThreeLike; fullBox: ThreeLike } {
  root.updateMatrixWorld(true);
  const bodyBox = new THREE.Box3();
  const fullBox = new THREE.Box3();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const w = new THREE.Vector4();
  const idx = new THREE.Vector4();
  const boneMat = new THREE.Matrix4();
  const skinned = new THREE.Vector3();
  const tmpBox = new THREE.Box3();

  root.traverse((node: ThreeLike) => {
    if (!node.isMesh || !node.visible) return;
    if (node.userData?.isOutline) return;
    const name = typeof node.name === 'string' ? node.name : '';
    if (name.startsWith('Mouth_')) return;
    // Ignore stowed/hidden weapons & calculator when measuring foot-to-head grounding
    const isBody = name.includes('Body');
    const isHalo = name.toLowerCase().includes('halo');
    if (!isBody && !isHalo) return;

    const pos = node.geometry?.attributes?.position;
    if (!pos) return;

    tmpBox.makeEmpty();
    if (node.isSkinnedMesh && node.skeleton && node.geometry.attributes.skinIndex && node.geometry.attributes.skinWeight) {
      node.skeleton.update();
      const si = node.geometry.attributes.skinIndex;
      const sw = node.geometry.attributes.skinWeight;
      const bones = node.skeleton.bones;
      const inverses = node.skeleton.boneInverses;
      const step = Math.max(1, Math.floor(pos.count / 1800));
      for (let i = 0; i < pos.count; i += step) {
        v.fromBufferAttribute(pos, i).applyMatrix4(node.bindMatrix);
        idx.fromBufferAttribute(si, i);
        w.fromBufferAttribute(sw, i);
        skinned.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const wt = w.getComponent(k);
          if (wt <= 0.0001) continue;
          const bIdx = Math.round(idx.getComponent(k));
          const bone = bones[bIdx];
          if (!bone) continue;
          boneMat.multiplyMatrices(bone.matrixWorld, inverses[bIdx]);
          s.copy(v).applyMatrix4(boneMat).multiplyScalar(wt);
          skinned.add(s);
        }
        skinned.applyMatrix4(node.bindMatrixInverse);
        tmpBox.expandByPoint(skinned);
      }
    } else {
      node.geometry.computeBoundingBox();
      if (node.geometry.boundingBox) {
        tmpBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld);
      }
    }

    if (!tmpBox.isEmpty()) {
      if (isBody) bodyBox.union(tmpBox);
      fullBox.union(tmpBox);
    }
  });

  if (bodyBox.isEmpty()) {
    bodyBox.setFromObject(root);
    fullBox.copy(bodyBox);
  }
  return { bodyBox, fullBox };
}

function makeContactShadowTexture(THREE: ThreeLike): ThreeLike {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(0,0,0,0.48)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.userData = { isSharedGLBAsset: true };
  return tex;
}

export function createGLBCharacterManager(
  THREE: ThreeLike,
  opts: { onReady?: (id: string) => void } = {}
) {
  let yuukaTemplate: GLBCharacterTemplate | null = null;
  let yuukaLoading = false;
  let yuukaFailed = false;
  let shadowTex: ThreeLike = null;
  let shadowMat: ThreeLike = null;
  let shadowGeo: ThreeLike = null;

  function ensureShadowDisc(): ThreeLike {
    if (!shadowTex) {
      shadowTex = makeContactShadowTexture(THREE);
      shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      });
      shadowMat.userData = { isSharedGLBAsset: true };
      shadowGeo = new THREE.PlaneGeometry(0.72, 0.72);
      shadowGeo.rotateX(-Math.PI / 2);
      shadowGeo.userData = { isSharedGLBAsset: true };
    }
    const disc = new THREE.Mesh(shadowGeo, shadowMat);
    disc.position.set(0, 0.012, 0);
    disc.renderOrder = 1;
    disc.userData = { isSharedGLBAsset: true };
    return disc;
  }

  function convertToAnimeBasicMaterial(orig: ThreeLike, isSkinned: boolean): ThreeLike {
    if (!orig) return orig;
    const hasMap = Boolean(orig.map);
    if (hasMap) {
      orig.map.encoding = THREE.sRGBEncoding;
      orig.map.needsUpdate = true;
    }
    const baseColor = hasMap
      ? new THREE.Color(0xffffff)
      : (orig.color && typeof orig.color.clone === 'function' ? orig.color.clone() : new THREE.Color(0xffffff));
    const mat = new THREE.MeshBasicMaterial({
      color: baseColor,
      map: hasMap ? orig.map : null,
      transparent: Boolean(orig.transparent),
      opacity: typeof orig.opacity === 'number' ? orig.opacity : 1,
      alphaTest: typeof orig.alphaTest === 'number' ? orig.alphaTest : 0,
      side: THREE.DoubleSide,
      vertexColors: false,
      skinning: isSkinned,
    });
    if (orig.name) mat.name = orig.name;
    mat.userData = { isSharedGLBAsset: true };
    mat.needsUpdate = true;
    return mat;
  }

  function tuneYuukaMaterials(root: ThreeLike) {
    root.traverse((node: ThreeLike) => {
      if (!node.isMesh) return;
      if (node.userData?.isOutline) return;
      // Avoid z-fighting from stacked duplicate mouth overlay meshes
      if (typeof node.name === 'string' && node.name.startsWith('Mouth_') && node.name !== 'Mouth_401') {
        node.visible = false;
      }
      node.castShadow = true;
      node.receiveShadow = false;
      node.frustumCulled = false; // SkinnedMesh bounds can lag behind skeletal animations
      if (Array.isArray(node.material)) {
        node.material = node.material.map((m: ThreeLike) => convertToAnimeBasicMaterial(m, Boolean(node.isSkinnedMesh)));
      } else if (node.material) {
        node.material = convertToAnimeBasicMaterial(node.material, Boolean(node.isSkinnedMesh));
      }
      if (node.geometry) {
        node.geometry.userData = Object.assign({}, node.geometry.userData, { isSharedGLBAsset: true });
      }
    });
  }

  function addYuukaOutlines(root: ThreeLike, sc: number) {
    const targets: ThreeLike[] = [];
    root.traverse((node: ThreeLike) => {
      if (!node.isMesh || !node.visible) return;
      if (node.userData?.isOutline) return;
      const nm = typeof node.name === 'string' ? node.name : '';
      if (/^Mouth_/i.test(nm)) return;
      if (!node.geometry?.attributes?.normal) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      const isTransparent = mats.some(
        (m: ThreeLike) => m && (m.transparent || (typeof m.alphaTest === 'number' && m.alphaTest > 0.05))
      );
      if (isTransparent) return;
      targets.push(node);
    });

    const thickness = 0.004 / Math.max(0.001, sc);
    const makeOutlineMat = (isSkinned: boolean): ThreeLike => {
      const outlineMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#1e1b4b'),
        side: THREE.BackSide,
        skinning: isSkinned,
      });
      outlineMat.userData = { isSharedGLBAsset: true };
      outlineMat.customProgramCacheKey = () => `yuuka-outline-${isSkinned ? 'skin' : 'static'}-${thickness.toFixed(6)}`;
      outlineMat.onBeforeCompile = (shader: ThreeLike) => {
        // 按归一化缩放比例反向换算，确保 1.62m 世界尺度下描边均匀清晰
        shader.uniforms.uThickness = { value: thickness };
        shader.vertexShader =
          'uniform float uThickness;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\n#ifndef USE_ENVMAP\nvec3 objectNormal = vec3( normal );\n#endif\nfloat _oLen = length( objectNormal );\nif ( _oLen > 0.0001 ) transformed += ( objectNormal / _oLen ) * uThickness;'
          );
      };
      return outlineMat;
    };

    let staticOutlineMat: ThreeLike = null;
    let skinnedOutlineMat: ThreeLike = null;
    for (const node of targets) {
      let shell: ThreeLike;
      if (node.isSkinnedMesh && node.skeleton) {
        if (!skinnedOutlineMat) skinnedOutlineMat = makeOutlineMat(true);
        shell = new THREE.SkinnedMesh(node.geometry, skinnedOutlineMat);
        shell.bind(node.skeleton, node.bindMatrix);
      } else {
        if (!staticOutlineMat) staticOutlineMat = makeOutlineMat(false);
        shell = new THREE.Mesh(node.geometry, staticOutlineMat);
      }
      shell.name = `${node.name || 'mesh'}_outline`;
      shell.castShadow = false;
      shell.receiveShadow = false;
      shell.frustumCulled = false;
      shell.userData = { isOutline: true, isSharedGLBAsset: true };
      node.add(shell);
    }
  }

  function loadYuuka(url = YUUKA_MODEL_URL): Promise<GLBCharacterTemplate | null> {
    if (yuukaTemplate) return Promise.resolve(yuukaTemplate);
    if (yuukaLoading || yuukaFailed) return Promise.resolve(null);
    if (!THREE || !THREE.GLTFLoader) {
      yuukaFailed = true;
      return Promise.resolve(null);
    }

    yuukaLoading = true;
    const loader = new THREE.GLTFLoader();
    return new Promise(resolve => {
      loader.load(
        url,
        (gltf: ThreeLike) => {
          try {
            const scene = gltf.scene;
            const animations: ThreeLike[] = gltf.animations || [];
            const clipMap = new Map<string, ThreeLike>();
            const animNames: string[] = [];
            for (const clip of animations) {
              if (clip && clip.name) {
                clipMap.set(clip.name, clip);
                animNames.push(clip.name);
              }
            }

            tuneYuukaMaterials(scene);

            // Pose on Cafe_Idle & measure true skinned body vertices so shoes sit FLUSH at y = 0
            const idleName = pickYuukaAnimName('idle', animNames);
            if (idleName && clipMap.has(idleName)) {
              const tempMixer = new THREE.AnimationMixer(scene);
              tempMixer.clipAction(clipMap.get(idleName)).play();
              tempMixer.update(0.05);
              tempMixer.stopAllAction();
              tempMixer.uncacheRoot(scene);
            }
            const { bodyBox, fullBox } = measureAnimatedBodyBounds(THREE, scene);
            const sz = new THREE.Vector3();
            const ctr = new THREE.Vector3();
            fullBox.getSize(sz);
            bodyBox.getCenter(ctr);

            const targetH = 1.62;
            const sc = targetH / Math.max(0.01, sz.y);
            scene.scale.setScalar(sc);
            // Ground strictly on animated Yuuka_Original_Body shoe soles (ignoring stowed weapons)
            scene.position.set(-ctr.x * sc, -bodyBox.min.y * sc, -ctr.z * sc);
            addYuukaOutlines(scene, sc);

            yuukaTemplate = {
              scene,
              animations,
              animNames,
              clipMap,
              baseScale: sc,
              height: targetH,
            };
            yuukaLoading = false;
            if (opts.onReady) opts.onReady('yuuka');
            resolve(yuukaTemplate);
          } catch (err) {
            console.warn('Yuuka GLB init failed:', err);
            yuukaLoading = false;
            yuukaFailed = true;
            resolve(null);
          }
        },
        undefined,
        (err: unknown) => {
          console.warn('Yuuka GLB load failed:', err);
          yuukaLoading = false;
          yuukaFailed = true;
          resolve(null);
        }
      );
    });
  }

  function spawnYuukaActor(): GLBActorInstance | null {
    if (!yuukaTemplate) return null;
    const holder = new THREE.Group();
    const cloned = SkeletonUtils.clone(yuukaTemplate.scene);
    cloned.traverse((node: ThreeLike) => {
      if (node.isMesh) {
        const isOutline = Boolean(node.userData?.isOutline);
        node.castShadow = !isOutline;
        node.receiveShadow = false;
        node.frustumCulled = false;
        if (node.isSkinnedMesh && node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          for (const m of mats) {
            if (m) m.skinning = true;
          }
        }
      }
    });
    holder.add(cloned);
    holder.add(ensureShadowDisc());
    holder.userData = { isCustomGLB: true, isSharedGLBAsset: true, glbCharId: 'yuuka', baseScale: yuukaTemplate.baseScale };

    const mixer = new THREE.AnimationMixer(cloned);
    const actions = new Map<string, ThreeLike>();
    const defaultAnim = pickYuukaAnimName('walk', yuukaTemplate.animNames);
    if (defaultAnim && yuukaTemplate.clipMap.has(defaultAnim)) {
      const act = mixer.clipAction(yuukaTemplate.clipMap.get(defaultAnim));
      act.play();
      actions.set(defaultAnim, act);
    }

    return {
      root: holder,
      mixer,
      currentAction: defaultAnim,
      actions,
      dispose() {
        mixer.stopAllAction();
        mixer.uncacheRoot(cloned);
      },
    };
  }

  function updateActorAnimation(actor: GLBActorInstance | null | undefined, action: CharacterAction, dt: number) {
    if (!actor || !yuukaTemplate) return;
    const want = pickYuukaAnimName(action, yuukaTemplate.animNames);
    if (want && want !== actor.currentAction && yuukaTemplate.clipMap.has(want)) {
      const prev = actor.currentAction ? actor.actions.get(actor.currentAction) : null;
      let next = actor.actions.get(want);
      if (!next) {
        next = actor.mixer.clipAction(yuukaTemplate.clipMap.get(want));
        actor.actions.set(want, next);
      }
      if (action === 'downed' && want === 'Vital_Death') {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = true;
      } else {
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.clampWhenFinished = false;
      }
      if (prev) prev.fadeOut(0.18);
      next.reset().fadeIn(0.18).play();
      actor.currentAction = want;
    }
    actor.mixer.update(Math.min(0.08, Math.max(0, dt)));
  }

  let zombieTemplate: ThreeLike | null = null;
  let zombieLoading = false;
  let zombieFailed = false;
  let zombieFallbackAssets: {
    headMat: ThreeLike;
    skinMat: ThreeLike;
    shirtMat: ThreeLike;
    pantsMat: ThreeLike;
    bootMat: ThreeLike;
    auraGeo: ThreeLike;
    auraMat: ThreeLike;
  } | null = null;

  function makeZombieFaceTexture(THREE: ThreeLike): ThreeLike {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const g = c.getContext('2d');
    if (g) {
      g.fillStyle = '#5a8c45';
      g.fillRect(0, 0, 16, 16);
      g.fillStyle = '#436d32';
      g.fillRect(0, 0, 16, 4);
      g.fillStyle = '#162112';
      g.fillRect(2, 6, 4, 2);
      g.fillRect(10, 6, 4, 2);
      g.fillStyle = '#3d642e';
      g.fillRect(6, 8, 4, 2);
      g.fillStyle = '#233b1a';
      g.fillRect(4, 12, 8, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.userData = { isSharedGLBAsset: true };
    return tex;
  }

  function ensureZombieFallbackAssets() {
    if (zombieFallbackAssets) return zombieFallbackAssets;
    const faceTex = makeZombieFaceTexture(THREE);
    const sideSkin = new THREE.MeshBasicMaterial({ color: 0x5a8c45 });
    const frontFace = new THREE.MeshBasicMaterial({ map: faceTex });
    const headMats = [sideSkin, sideSkin, sideSkin, sideSkin, frontFace, sideSkin];
    const skinMat = new THREE.MeshBasicMaterial({ color: 0x52823f });
    const shirtMat = new THREE.MeshBasicMaterial({ color: 0x149cb8 });
    const pantsMat = new THREE.MeshBasicMaterial({ color: 0x3b3c8a });
    const bootMat = new THREE.MeshBasicMaterial({ color: 0x263142 });
    const auraGeo = new THREE.RingGeometry(0.32, 0.44, 18);
    auraGeo.rotateX(-Math.PI / 2);
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    for (const obj of [faceTex, sideSkin, frontFace, skinMat, shirtMat, pantsMat, bootMat, auraGeo, auraMat]) {
      obj.userData = { isSharedGLBAsset: true };
    }
    zombieFallbackAssets = { headMat: headMats, skinMat, shirtMat, pantsMat, bootMat, auraGeo, auraMat };
    return zombieFallbackAssets;
  }

  function tuneZombieTemplate(scene: ThreeLike) {
    scene.traverse((node: ThreeLike) => {
      if (!node.isMesh) return;
      node.castShadow = true;
      node.receiveShadow = false;
      node.frustumCulled = false;
      const convertMat = (orig: ThreeLike): ThreeLike => {
        if (!orig) return orig;
        const hasMap = Boolean(orig.map);
        if (hasMap) {
          orig.map.magFilter = THREE.NearestFilter;
          orig.map.minFilter = THREE.NearestFilter;
          orig.map.generateMipmaps = false;
          orig.map.encoding = THREE.sRGBEncoding;
          orig.map.needsUpdate = true;
        }
        const mat = new THREE.MeshBasicMaterial({
          color: hasMap ? 0xffffff : 0x5a8c45,
          map: hasMap ? orig.map : null,
        });
        mat.userData = { isSharedGLBAsset: true };
        return mat;
      };
      if (Array.isArray(node.material)) {
        node.material = node.material.map(convertMat);
      } else if (node.material) {
        node.material = convertMat(node.material);
      }
      if (node.geometry) {
        node.geometry.userData = Object.assign({}, node.geometry.userData, { isSharedGLBAsset: true });
      }
    });
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const sz = new THREE.Vector3();
    const ctr = new THREE.Vector3();
    box.getSize(sz);
    box.getCenter(ctr);
    const targetH = 1.66;
    const sc = targetH / Math.max(0.01, sz.y);
    scene.scale.setScalar(sc);
    scene.position.set(-ctr.x * sc, -box.min.y * sc, -ctr.z * sc);
  }

  function loadZombie(url = ZOMBIE_MODEL_URL): Promise<ThreeLike | null> {
    if (zombieTemplate) return Promise.resolve(zombieTemplate);
    if (zombieLoading || zombieFailed) return Promise.resolve(null);
    if (!THREE || !THREE.GLTFLoader) {
      zombieFailed = true;
      return Promise.resolve(null);
    }
    zombieLoading = true;
    const loader = new THREE.GLTFLoader();
    return new Promise(resolve => {
      loader.load(
        url,
        (gltf: ThreeLike) => {
          try {
            const scene = gltf.scene;
            tuneZombieTemplate(scene);
            zombieTemplate = scene;
            zombieLoading = false;
            if (opts.onReady) opts.onReady('zombie');
            resolve(zombieTemplate);
          } catch (err) {
            console.warn('Zombie GLB init failed:', err);
            zombieLoading = false;
            zombieFailed = true;
            resolve(null);
          }
        },
        undefined,
        (err: unknown) => {
          console.warn('Zombie GLB load failed:', err);
          zombieLoading = false;
          zombieFailed = true;
          resolve(null);
        }
      );
    });
  }

  function buildProceduralZombieRoot(): {
    group: ThreeLike;
    headNode: ThreeLike;
    armL: ThreeLike;
    armR: ThreeLike;
    legL: ThreeLike;
    legR: ThreeLike;
  } {
    const a = ensureZombieFallbackAssets();
    const g = new THREE.Group();

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.64, 0.22), a.shirtMat);
    torso.position.set(0, 0.96, 0);
    g.add(torso);

    const headNode = new THREE.Group();
    headNode.position.set(0, 1.28, 0);
    const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.44), a.headMat);
    headMesh.position.set(0, 0.22, 0);
    headNode.add(headMesh);
    g.add(headNode);

    const makeArm = (sx: number) => {
      const piv = new THREE.Group();
      piv.position.set(sx * 0.33, 1.22, 0);
      piv.rotation.x = -Math.PI * 0.45;
      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.20), a.shirtMat);
      sleeve.position.set(0, -0.08, 0);
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.42, 0.20), a.skinMat);
      forearm.position.set(0, -0.38, 0);
      piv.add(sleeve, forearm);
      g.add(piv);
      return piv;
    };
    const armL = makeArm(1);
    const armR = makeArm(-1);

    const makeLeg = (sx: number) => {
      const piv = new THREE.Group();
      piv.position.set(sx * 0.11, 0.64, 0);
      const pant = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.50, 0.21), a.pantsMat);
      pant.position.set(0, -0.25, 0);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.21), a.bootMat);
      boot.position.set(0, -0.57, 0);
      piv.add(pant, boot);
      g.add(piv);
      return piv;
    };
    const legL = makeLeg(1);
    const legR = makeLeg(-1);

    return { group: g, headNode, armL, armR, legL, legR };
  }

  function normalizeZombieArchetype(variant: ZombieVariant): 'walker' | 'runner' | 'brute' | 'alpha' {
    if (variant === 'raider_elite' || variant === 'alpha') return 'alpha';
    if (variant === 'roach' || variant === 'runner') return 'runner';
    if (variant === 'brute') return 'brute';
    return 'walker';
  }

  function spawnZombieActor(optsSpawn: { variant?: ZombieVariant } = {}): ZombieActorInstance {
    const variant: ZombieVariant = optsSpawn.variant || 'walker';
    const arch = normalizeZombieArchetype(variant);
    const holder = new THREE.Group();
    const assets = ensureZombieFallbackAssets();
    const ownedMats: ThreeLike[] = [];
    const ownedGeos: ThreeLike[] = [];
    let headNode: ThreeLike = null;
    let armL: ThreeLike = null;
    let armR: ThreeLike = null;
    let legL: ThreeLike = null;
    let legR: ThreeLike = null;
    let fromGlb = false;

    const tintColor =
      arch === 'runner' ? 0xc2f078 :
      arch === 'brute'  ? 0x7fb0a2 :
      arch === 'alpha'  ? 0xc05582 :
      0xffffff;

    if (zombieTemplate) {
      fromGlb = true;
      const cloned = zombieTemplate.clone(true);
      cloned.traverse((n: ThreeLike) => {
        if (n.name === 'Head') headNode = n;
        else if (n.name === 'LeftArm') armL = n;
        else if (n.name === 'RightArm') armR = n;
        else if (n.name === 'LeftLeg') legL = n;
        else if (n.name === 'RightLeg') legR = n;
        if (n.isMesh && arch !== 'walker') {
          const cloneMat = (m: ThreeLike) => {
            if (!m || typeof m.clone !== 'function') return m;
            const c = m.clone();
            c.userData = { isSharedGLBAsset: false };
            if (c.color && typeof c.color.setHex === 'function') c.color.setHex(tintColor);
            ownedMats.push(c);
            return c;
          };
          if (Array.isArray(n.material)) n.material = n.material.map(cloneMat);
          else if (n.material) n.material = cloneMat(n.material);
        }
      });
      holder.add(cloned);
    } else {
      const proc = buildProceduralZombieRoot();
      headNode = proc.headNode;
      armL = proc.armL;
      armR = proc.armR;
      legL = proc.legL;
      legR = proc.legR;
      if (arch !== 'walker') {
        proc.group.traverse((n: ThreeLike) => {
          if (!n.isMesh) return;
          const cloneMat = (m: ThreeLike) => {
            if (!m || typeof m.clone !== 'function') return m;
            const c = m.clone();
            c.userData = { isSharedGLBAsset: false };
            if (c.color && typeof c.color.multiply === 'function') {
              c.color.multiply(new THREE.Color(tintColor));
            }
            ownedMats.push(c);
            return c;
          };
          if (Array.isArray(n.material)) n.material = n.material.map(cloneMat);
          else if (n.material) n.material = cloneMat(n.material);
        });
      }
      holder.add(proc.group);
    }

    // Brute: square yellow miner helmet on head
    if (arch === 'brute' && headNode) {
      const helmGeo = new THREE.BoxGeometry(0.50, 0.16, 0.50);
      const helmMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
      const lampGeo = new THREE.BoxGeometry(0.12, 0.08, 0.06);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const helm = new THREE.Mesh(helmGeo, helmMat);
      helm.position.set(0, fromGlb ? 0.36 : 0.44, 0);
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(0, 0.0, 0.27);
      helm.add(lamp);
      headNode.add(helm);
      ownedGeos.push(helmGeo, lampGeo);
      ownedMats.push(helmMat, lampMat);
    }

    // Alpha: glowing crimson eyes + purple floor aura
    if (arch === 'alpha') {
      const aura = new THREE.Mesh(assets.auraGeo, assets.auraMat);
      aura.position.set(0, 0.02, 0);
      aura.userData = { isSharedGLBAsset: true };
      holder.add(aura);
      if (headNode) {
        const eyeGeo = new THREE.BoxGeometry(0.08, 0.05, 0.04);
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });
        const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
        eyeL.position.set(-0.10, fromGlb ? 0.20 : 0.24, 0.23);
        const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
        eyeR.position.set(0.10, fromGlb ? 0.20 : 0.24, 0.23);
        headNode.add(eyeL, eyeR);
        ownedGeos.push(eyeGeo);
        ownedMats.push(eyeMat);
      }
    }

    const baseScale =
      arch === 'alpha'  ? 1.38 :
      arch === 'brute'  ? 1.25 :
      arch === 'runner' ? 0.78 :
      1.0;
    holder.scale.setScalar(baseScale);
    holder.add(ensureShadowDisc());
    holder.userData = { isZombieActor: true, isSharedGLBAsset: true, variant: arch };

    return {
      root: holder,
      headNode,
      armL,
      armR,
      legL,
      legR,
      fromGlb,
      variant,
      dispose() {
        ownedMats.forEach(m => m?.dispose?.());
        ownedGeos.forEach(g => g?.dispose?.());
      },
    };
  }

  function updateZombieAnimation(actor: ZombieActorInstance | null | undefined, t: number, phase = 0) {
    if (!actor) return;
    const arch = normalizeZombieArchetype(actor.variant);
    const spd =
      arch === 'runner' ? 10.2 :
      arch === 'alpha'  ? 7.8 :
      arch === 'brute'  ? 5.2 :
      6.6;
    const armMult =
      arch === 'runner' ? 1.4 :
      arch === 'alpha'  ? 1.25 :
      arch === 'brute'  ? 0.9 :
      1.0;
    const swing = Math.sin(t * spd + phase);
    if (actor.legL) actor.legL.rotation.x = swing * 0.55;
    if (actor.legR) actor.legR.rotation.x = -swing * 0.55;
    const baseArm = -Math.PI * 0.45;
    if (actor.armL) actor.armL.rotation.x = baseArm + Math.sin(t * spd * 0.85 + phase) * 0.22 * armMult;
    if (actor.armR) actor.armR.rotation.x = baseArm - Math.sin(t * spd * 0.85 + phase) * 0.22 * armMult;
    if (actor.headNode) {
      actor.headNode.rotation.z = Math.sin(t * 2.4 + phase) * 0.08;
      actor.headNode.rotation.x = Math.sin(t * 3.1 + phase) * 0.06;
    }
  }

  return {
    loadYuuka,
    isYuukaReady: () => Boolean(yuukaTemplate),
    spawnYuukaActor,
    updateActorAnimation,
    getYuukaTemplate: () => yuukaTemplate,
    loadZombie,
    isZombieReady: () => Boolean(zombieTemplate),
    spawnZombieActor,
    updateZombieAnimation,
    createPortraitClone: () => {
      if (!yuukaTemplate) return null;
      const cloned = SkeletonUtils.clone(yuukaTemplate.scene);
      const idleName = pickYuukaAnimName('idle', yuukaTemplate.animNames);
      if (idleName && yuukaTemplate.clipMap.has(idleName)) {
        const m = new THREE.AnimationMixer(cloned);
        m.clipAction(yuukaTemplate.clipMap.get(idleName)).play();
        m.update(0.12);
        m.stopAllAction();
        m.uncacheRoot(cloned);
      }
      return cloned;
    },
  };
}
