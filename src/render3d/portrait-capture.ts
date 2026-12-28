import { buildStylizedDweller3D, getSharedCharacterAssets } from './character-style';
import { disposeObject3D } from './dispose';
import type { CharacterStyle, DwellerState, OutfitConfig } from '../types/game';

const PORTRAIT_CACHE_KEY = 'vault42_portraits_v3';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ThreeLike = any;

/**
 * Single shared offscreen WebGL snapshotter producing crisp front-facing
 * transparent PNG portraits for Codex cards & Dweller Profile Cards.
 * Uses at most ONE shared WebGL context (never 1 per card).
 */
export class PortraitCaptureService {
  private THREE: ThreeLike;
  private renderer: ThreeLike = null;
  private scene: ThreeLike = null;
  private camera: ThreeLike = null;
  private memoryCache = new Map<string, string>();
  private unavailable = false;

  constructor(THREE: ThreeLike) {
    this.THREE = THREE;
    this.hydrateCache();
  }

  private hydrateCache() {
    try {
      const raw = localStorage.getItem(PORTRAIT_CACHE_KEY);
      if (!raw) return;
      const obj = JSON.parse(raw) as Record<string, string>;
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === 'string' && v.startsWith('data:image/')) {
          this.memoryCache.set(k, v);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private persistCache() {
    try {
      const obj: Record<string, string> = {};
      let count = 0;
      for (const [k, v] of this.memoryCache.entries()) {
        if (count++ >= 24) break; // keep localStorage compact
        obj[k] = v;
      }
      localStorage.setItem(PORTRAIT_CACHE_KEY, JSON.stringify(obj));
    } catch {
      // ignore quota errors
    }
  }

  private ensureRenderer(): boolean {
    if (this.unavailable) return false;
    if (this.renderer && this.scene && this.camera) return true;
    try {
      const THREE = this.THREE;
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setPixelRatio(1);
      renderer.setSize(160, 160, false);

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfef9c3, 0x334155, 0.95));
      const key = new THREE.DirectionalLight(0xfffbeb, 1.15);
      key.position.set(1.6, 2.2, 3.0);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x7dd3fc, 0.55);
      rim.position.set(-2.0, 1.6, -1.8);
      scene.add(rim);

      const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      return true;
    } catch {
      this.unavailable = true;
      return false;
    }
  }

  captureDwellerPortrait(
    d: Partial<DwellerState> & Record<string, unknown>,
    style: CharacterStyle,
    outfit: OutfitConfig,
    showOutlines: boolean,
    glbClone: ThreeLike = null,
  ): string | null {
    const hasGlb = Boolean(glbClone);
    const cacheKey = `${hasGlb ? 'glb' : style}:${String(d.name || d.id || 'dw')}:${String(d.uniqueLook || '')}:${String(d.seeleForm || '')}:${outfit.id}:${String(d.weapon || 'fist')}:${showOutlines ? 1 : 0}`;
    const existing = this.memoryCache.get(cacheKey);
    if (existing) return existing;
    if (!this.ensureRenderer()) return null;

    let actor: ThreeLike = null;
    try {
      actor = glbClone || buildStylizedDweller3D(this.THREE, d, {
        style,
        outfit,
        showOutlines,
        weaponId: String(d.weapon || 'fist'),
      });
      this.scene.add(actor);

      if (hasGlb) {
        actor.updateMatrixWorld(true);
        const box = new this.THREE.Box3().setFromObject(actor);
        const ctr = new this.THREE.Vector3();
        box.getCenter(ctr);
        const h = Math.max(0.1, box.max.y - box.min.y);
        const headY = box.max.y - h * 0.28;
        this.camera.position.set(0.06, headY + 0.04, 1.52);
        this.camera.lookAt(0, headY - 0.06, 0);
      } else {
        // Frame neatly on upper chest + head
        const headY = actor.userData?.headGroup?.position?.y ?? (style === 'chibi' ? 0.96 : 1.48);
        const dist = style === 'chibi' ? 1.75 : 1.12;
        const targetY = style === 'chibi' ? headY - 0.12 : headY - 0.08;
        this.camera.position.set(0.16, targetY + 0.06, dist);
        this.camera.lookAt(0, targetY, 0);
      }

      this.renderer.clear();
      this.renderer.render(this.scene, this.camera);
      const dataUrl: string = this.renderer.domElement.toDataURL('image/png');
      this.memoryCache.set(cacheKey, dataUrl);
      this.persistCache();
      return dataUrl;
    } catch {
      return null;
    } finally {
      if (actor) {
        this.scene.remove(actor);
        if (!hasGlb) {
          const shared = getSharedCharacterAssets();
          disposeObject3D(actor, {
            geos: new Set(shared.geos),
            mats: new Set(shared.mats),
            texs: new Set(shared.texs),
          });
        }
      }
    }
  }

  clearCache(): void {
    this.memoryCache.clear();
    try {
      localStorage.removeItem(PORTRAIT_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}
