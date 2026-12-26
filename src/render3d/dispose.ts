import * as THREE from 'three';

/** Reusable scratch math objects to prevent GC churn in animation loops */
export const scratchVec3 = new THREE.Vector3();
export const scratchVec3B = new THREE.Vector3();
export const scratchMat4 = new THREE.Matrix4();
export const scratchQuat = new THREE.Quaternion();
export const scratchColor = new THREE.Color();

export interface Protected3DAssets {
  geos: Set<unknown>;
  mats: Set<unknown>;
  texs: Set<unknown>;
}

const TEX_KEYS = [
  'map',
  'bumpMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'alphaMap',
  'aoMap',
  'envMap',
] as const;

export function disposeObject3D(root: THREE.Object3D | null | undefined, protectedAssets?: Protected3DAssets): void {
  if (!root) return;
  const geos = protectedAssets?.geos;
  const mats = protectedAssets?.mats;
  const texs = protectedAssets?.texs;

  root.traverse((obj: THREE.Object3D) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && (!geos || !geos.has(mesh.geometry))) {
      mesh.geometry.dispose();
    }
    if (!mesh.material) return;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of list) {
      if (!m || (mats && mats.has(m))) continue;
      const matRec = m as unknown as Record<string, unknown>;
      for (const k of TEX_KEYS) {
        const tex = matRec[k] as THREE.Texture | undefined;
        if (tex && typeof tex.dispose === 'function' && (!texs || !texs.has(tex))) {
          tex.dispose();
        }
      }
      m.dispose();
    }
  });
}
