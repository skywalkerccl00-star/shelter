/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module 'three/examples/jsm/loaders/GLTFLoader.js' {
  import type * as THREE from 'three';
  export interface GLTF {
    scene: THREE.Group;
    scenes: THREE.Group[];
    animations: THREE.AnimationClip[];
    cameras: THREE.Camera[];
    asset: Record<string, unknown>;
  }
  export class GLTFLoader {
    parse(
      data: ArrayBuffer | string,
      path: string,
      onLoad: (gltf: GLTF) => void,
      onError?: (error: ErrorEvent) => void,
    ): void;
    load(
      url: string,
      onLoad: (gltf: GLTF) => void,
      onProgress?: (event: ProgressEvent) => void,
      onError?: (error: ErrorEvent) => void,
    ): void;
  }
}
