/**
 * High-performance async sprite-strip baker for heavy Spine 4.1 MeshAttachment rigs.
 *
 * Why: @esotericsoftware/spine-canvas SkeletonRenderer.drawImages() skips all
 * MeshAttachments, forcing drawTriangles() to run ~1,700–2,200 Canvas2D
 * save/transform/clip/drawImage/restore calls PER character PER frame (~100k+/sec
 * with 2 live characters). Baking each animation ONCE incrementally into a small
 * horizontal sprite strip reduces per-frame rendering to a single blit
 * (ctx.drawImage), eliminating CPU lag completely while keeping smooth motion.
 */

import { createSpineWebGLBaker, type SpineWebGLBaker } from './spine-webgl-baker';
import { resolvePublicAsset } from '../utils/asset-url';

export type SeeleFormKey = '01' | '02' | '03' | '04';
export type SpineAnimSlot = 'idle' | 'walk' | 'attack';

export interface SeeleFormMeta {
  label: string;
  base: string;
  idle: string;
  walk: string;
  attack: string;
}

export const SEELE_FORM_META: Record<SeeleFormKey, SeeleFormMeta> = {
  '01': { label: '蓝紫日常', base: 'SeeleSpine01', idle: '1_idle', walk: '2_walking_default', attack: '9_Attack' },
  '02': { label: '表希儿·白裙', base: 'SeeleSpine02', idle: '1_idle', walk: '2_walking_default', attack: '3_WaveHands' },
  '03': { label: '黑希儿', base: 'SeeleSpine03', idle: '1_idle', walk: '2_walking_default', attack: '4_WaveClaws' },
  '04': { label: '生死律装', base: 'SeeleSpine04', idle: '1_idle', walk: '2_walking_default', attack: '8_Meditation' },
};

export interface BakedStrip {
  canvas: HTMLCanvasElement;
  frameW: number;
  frameH: number;
  frameCount: number;
  bakedCount: number;
  duration: number;
}

export interface SpriteFrameRef {
  canvas: HTMLCanvasElement;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface FrameBudget {
  idle: number;
  walk: number;
  attack: number;
}

/** Pure helper: chooses frame count budget per animation based on quality tier */
export function resolveSpineFrameBudget(isLowTier: boolean): FrameBudget {
  if (isLowTier) {
    return { idle: 6, walk: 4, attack: 4 };
  }
  return { idle: 10, walk: 8, attack: 6 };
}

/** Pure helper: maps elapsed animation time to a valid baked frame index */
export function pickBakedFrameIndex(timeSec: number, durationSec: number, bakedCount: number, targetCount: number): number {
  if (bakedCount <= 1 || durationSec <= 0.001 || targetCount <= 1) return 0;
  const norm = ((timeSec % durationSec) + durationSec) % durationSec;
  const ideal = Math.floor((norm / durationSec) * targetCount);
  return Math.min(bakedCount - 1, Math.max(0, ideal));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type SpineGlobal = any;

interface FormEntry {
  formKey: SeeleFormKey;
  ready: boolean;
  loading: boolean;
  failed: boolean;
  strips: Partial<Record<SpineAnimSlot, BakedStrip>>;
  // Temporary bake runtime (nulled immediately once all animations are baked!)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  skeleton: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  renderer: any;
  glBaker: SpineWebGLBaker | null;
  scratchCanvas: HTMLCanvasElement | null;
  bounds: { x: number; y: number; w: number; h: number } | null;
  bakeQueue: Array<{ slot: SpineAnimSlot; animName: string; duration: number; frameIdx: number; targetCount: number }>;
  bakeTimer: number | null;
  lastUsedAt: number;
  disposeTextures?: () => void;
}

export interface SpineSpriteCacheOptions {
  frameSize?: number;
  bakeIntervalMs?: number;
  maxCachedForms?: number;
  isLowTier?: () => boolean;
}

export function createSpineSpriteCache(spineRef: SpineGlobal | (() => SpineGlobal), opts: SpineSpriteCacheOptions = {}) {
  const FRAME_W = opts.frameSize ?? 160;
  const FRAME_H = opts.frameSize ?? 160;
  const BAKE_INTERVAL_MS = opts.bakeIntervalMs ?? 28;
  const MAX_CACHED_FORMS = opts.maxCachedForms ?? 2;
  const isLowTier = opts.isLowTier ?? (() => false);

  const entries = new Map<SeeleFormKey, FormEntry>();
  const getSpine = () => (typeof spineRef === 'function' ? spineRef() : spineRef);

  function releaseBakeRuntime(entry: FormEntry) {
    if (entry.bakeTimer !== null) {
      clearTimeout(entry.bakeTimer);
      entry.bakeTimer = null;
    }
    entry.bakeQueue.length = 0;
    entry.skeleton = null;
    entry.state = null;
    entry.renderer = null;
    if (entry.glBaker) {
      entry.glBaker.dispose();
      entry.glBaker = null;
    }
    entry.scratchCanvas = null;
    if (entry.disposeTextures) {
      entry.disposeTextures();
      entry.disposeTextures = undefined;
    }
  }

  function evictOldForms(keepKeys: Set<SeeleFormKey>) {
    if (entries.size <= MAX_CACHED_FORMS) return;
    const candidates = [...entries.values()]
      .filter(e => !keepKeys.has(e.formKey))
      .sort((a, b) => a.lastUsedAt - b.lastUsedAt);
    while (entries.size > MAX_CACHED_FORMS && candidates.length > 0) {
      const victim = candidates.shift()!;
      releaseBakeRuntime(victim);
      for (const strip of Object.values(victim.strips)) {
        if (strip) {
          strip.canvas.width = 0;
          strip.canvas.height = 0;
        }
      }
      victim.strips = {};
      entries.delete(victim.formKey);
    }
  }

  function renderOneBakedFrame(entry: FormEntry, task: FormEntry['bakeQueue'][number]) {
    if (!entry.skeleton || !entry.state || !entry.bounds) return;
    if (!entry.glBaker && (!entry.renderer || !entry.scratchCanvas)) return;
    const strip = entry.strips[task.slot];
    if (!strip) return;

    // Reset pose so switching between idle/walk/attack leaves no residual bone state
    const sampleT = task.targetCount > 1 ? (task.frameIdx / task.targetCount) * task.duration : 0;
    entry.skeleton.setToSetupPose();
    entry.state.setAnimation(0, task.animName, true);
    entry.state.update(sampleT);
    entry.state.apply(entry.skeleton);
    entry.skeleton.updateWorldTransform();

    let sourceCanvas: HTMLCanvasElement;
    if (entry.glBaker) {
      // Seam-free GPU rasterization: zero anti-aliasing cracks between mesh triangles
      entry.glBaker.drawFrame(entry.skeleton, entry.bounds, 8);
      sourceCanvas = entry.glBaker.canvas;
    } else {
      const sctx = entry.scratchCanvas!.getContext('2d');
      if (!sctx) return;
      const b = entry.bounds;
      const sc = Math.min((FRAME_W * 0.86) / b.w, (FRAME_H * 0.88) / b.h);
      const cx = b.x + b.w * 0.5;
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, FRAME_W, FRAME_H);
      sctx.save();
      sctx.translate(FRAME_W * 0.5, FRAME_H - 8);
      sctx.scale(sc, -sc);
      sctx.translate(-cx, -b.y);
      entry.renderer.draw(entry.skeleton);
      sctx.restore();
      sourceCanvas = entry.scratchCanvas!;
    }

    const dstCtx = strip.canvas.getContext('2d');
    if (dstCtx) {
      dstCtx.clearRect(task.frameIdx * FRAME_W, 0, FRAME_W, FRAME_H);
      dstCtx.drawImage(sourceCanvas, task.frameIdx * FRAME_W, 0);
      strip.bakedCount = Math.max(strip.bakedCount, task.frameIdx + 1);
    }
    entry.ready = true;
  }

  function scheduleNextBake(entry: FormEntry) {
    if (entry.bakeTimer !== null) return;
    if (entry.bakeQueue.length === 0) {
      releaseBakeRuntime(entry);
      return;
    }
    entry.bakeTimer = window.setTimeout(() => {
      entry.bakeTimer = null;
      const task = entry.bakeQueue.shift();
      if (task) {
        try {
          renderOneBakedFrame(entry, task);
        } catch {
          // stop baking if context was torn down
          releaseBakeRuntime(entry);
          return;
        }
      }
      if (entry.bakeQueue.length > 0) {
        scheduleNextBake(entry);
      } else {
        releaseBakeRuntime(entry);
      }
    }, BAKE_INTERVAL_MS);
  }

  function loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  function ensureForm(formKey: SeeleFormKey, activeKeepKeys?: SeeleFormKey[]): FormEntry | null {
    const existing = entries.get(formKey);
    if (existing) {
      existing.lastUsedAt = performance.now();
      return existing;
    }

    const spine = getSpine();
    if (!spine || !spine.TextureAtlas || !spine.SkeletonBinary) {
      return null;
    }

    const keepSet = new Set<SeeleFormKey>(activeKeepKeys || [formKey]);
    keepSet.add(formKey);
    evictOldForms(keepSet);

    const meta = SEELE_FORM_META[formKey] || SEELE_FORM_META['01'];
    const entry: FormEntry = {
      formKey,
      ready: false,
      loading: true,
      failed: false,
      strips: {},
      skeleton: null,
      state: null,
      renderer: null,
      glBaker: null,
      scratchCanvas: null,
      bounds: null,
      bakeQueue: [],
      bakeTimer: null,
      lastUsedAt: performance.now(),
    };
    entries.set(formKey, entry);

    const prefix = resolvePublicAsset(`assets/spine/${meta.base}`);
    Promise.all([
      fetch(`${prefix}.atlas`).then(r => {
        if (!r.ok) throw new Error(`atlas HTTP ${r.status}`);
        return r.text();
      }),
      fetch(`${prefix}.skel`).then(r => {
        if (!r.ok) throw new Error(`skel HTTP ${r.status}`);
        return r.arrayBuffer();
      }),
      loadImage(`${prefix}.webp`),
    ])
      .then(([atlasTxt, skelBuf, img]) => {
        // Guard against evicted entry during async fetch
        if (entries.get(formKey) !== entry) return;

        // Use the original atlas image directly (no downscaling!):
        // spine-core MeshAttachment.updateRegion() mixes region.u/v (divided by atlas page size 1024)
        // with region.originalWidth/offsetX divided by image.width/height — downscaling scrambles UVs!
        const atlas = new spine.TextureAtlas(atlasTxt);
        for (const page of atlas.pages) {
          page.setTexture(new spine.CanvasTexture(img));
        }

        const skelBin = new spine.SkeletonBinary(new spine.AtlasAttachmentLoader(atlas));
        skelBin.scale = 0.25;
        const skelData = skelBin.readSkeletonData(new Uint8Array(skelBuf));

        const skeleton = new spine.Skeleton(skelData);
        const stateData = new spine.AnimationStateData(skelData);
        const animState = new spine.AnimationState(stateData);

        skeleton.setToSetupPose();
        skeleton.updateWorldTransform();
        const offset = new spine.Vector2();
        const size = new spine.Vector2();
        skeleton.getBounds(offset, size, []);

        const isPMA = atlas.pages.length > 0 ? Boolean(atlas.pages[0].pma) : true;
        const glBaker = createSpineWebGLBaker(spine, img, FRAME_W, FRAME_H, isPMA);
        let scratchCanvas: HTMLCanvasElement | null = null;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let renderer: any = null;
        if (!glBaker) {
          scratchCanvas = document.createElement('canvas');
          scratchCanvas.width = FRAME_W;
          scratchCanvas.height = FRAME_H;
          const sctx = scratchCanvas.getContext('2d');
          renderer = new spine.SkeletonRenderer(sctx);
          renderer.triangleRendering = true;
        }

        entry.skeleton = skeleton;
        entry.state = animState;
        entry.renderer = renderer;
        entry.glBaker = glBaker;
        entry.scratchCanvas = scratchCanvas;
        entry.bounds = { x: offset.x, y: offset.y, w: Math.max(10, size.x), h: Math.max(10, size.y) };
        entry.disposeTextures = () => {
          for (const page of atlas.pages) {
            page.texture?.dispose?.();
          }
        };

        const budget = resolveSpineFrameBudget(isLowTier());
        const slots: Array<{ slot: SpineAnimSlot; wanted: string; count: number }> = [
          { slot: 'idle', wanted: meta.idle, count: budget.idle },
          { slot: 'walk', wanted: meta.walk, count: budget.walk },
          { slot: 'attack', wanted: meta.attack, count: budget.attack },
        ];

        for (const s of slots) {
          const anim = skelData.animations.find((a: { name: string }) => a.name === s.wanted) || skelData.animations[0];
          if (!anim) continue;
          const dur = Math.max(0.01, Number(anim.duration || 1));
          const count = dur < 0.05 ? 1 : s.count;
          const stripCanvas = document.createElement('canvas');
          stripCanvas.width = FRAME_W * count;
          stripCanvas.height = FRAME_H;
          entry.strips[s.slot] = {
            canvas: stripCanvas,
            frameW: FRAME_W,
            frameH: FRAME_H,
            frameCount: count,
            bakedCount: 0,
            duration: dur,
          };
          for (let i = 0; i < count; i++) {
            entry.bakeQueue.push({
              slot: s.slot,
              animName: anim.name,
              duration: dur,
              frameIdx: i,
              targetCount: count,
            });
          }
        }

        // Prioritize frame 0 of idle immediately so the character appears right away
        const firstTask = entry.bakeQueue.shift();
        if (firstTask) {
          renderOneBakedFrame(entry, firstTask);
        }
        entry.loading = false;
        scheduleNextBake(entry);
      })
      .catch(err => {
        console.warn(`Seele Spine ${formKey} load failed:`, err);
        entry.loading = false;
        entry.failed = true;
        releaseBakeRuntime(entry);
      });

    return entry;
  }

  function getFrame(formKey: SeeleFormKey, animSlot: SpineAnimSlot, timeSec: number, activeKeepKeys?: SeeleFormKey[]): SpriteFrameRef | null {
    const entry = ensureForm(formKey, activeKeepKeys);
    if (!entry || !entry.ready) return null;
    const strip = entry.strips[animSlot] || entry.strips.idle;
    if (!strip || strip.bakedCount <= 0) return null;
    const idx = pickBakedFrameIndex(timeSec, strip.duration, strip.bakedCount, strip.frameCount);
    return {
      canvas: strip.canvas,
      sx: idx * strip.frameW,
      sy: 0,
      sw: strip.frameW,
      sh: strip.frameH,
    };
  }

  function isReady(formKey: SeeleFormKey): boolean {
    return Boolean(entries.get(formKey)?.ready);
  }

  function getCachedFormKeys(): SeeleFormKey[] {
    return [...entries.keys()];
  }

  function disposeAll(): void {
    for (const entry of entries.values()) {
      releaseBakeRuntime(entry);
      for (const strip of Object.values(entry.strips)) {
        if (strip) {
          strip.canvas.width = 0;
          strip.canvas.height = 0;
        }
      }
      entry.strips = {};
    }
    entries.clear();
  }

  return {
    ensureForm,
    getFrame,
    isReady,
    getCachedFormKeys,
    disposeAll,
  };
}
