import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as spine from '@esotericsoftware/spine-canvas';

export type ThreeWithLoaders = typeof THREE & { GLTFLoader: typeof GLTFLoader };

/**
 * Bundles pinned npm Three.js r128, GLTFLoader, and Spine Canvas 4.1.56 locally
 * (eliminating external CDN scripts) and bridges globals for the runtime layer.
 */
export function initLocalVendors(): { THREE: ThreeWithLoaders; spine: typeof spine } {
  const threeBridge = Object.assign({}, THREE, { GLTFLoader }) as ThreeWithLoaders;
  const w = window as unknown as Record<string, unknown>;
  w.THREE = threeBridge;
  w.spine = spine;
  return { THREE: threeBridge, spine };
}

export { THREE, GLTFLoader, spine };
