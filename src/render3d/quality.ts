import type { QualityTier } from '../types/game';

export interface QualityProfile {
  effectiveTier: Exclude<QualityTier, 'auto'>;
  pixelRatioCap: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: number;
  shadowUpdateIntervalMs: number;
  anisotropy: number;
  useAfterDraw: boolean;
  maxLights: number;
}

let cachedSoftwareGl: boolean | null = null;

export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const coarse = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
    const shortSide = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
    const hasTouch = typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0;
    return coarse || (hasTouch && shortSide <= 950);
  } catch {
    return false;
  }
}

/**
 * Probes WebGL renderer string (never user-agent) to detect software rasterizers
 * (SwiftShader, llvmpipe, WARP) and immediately releases the temporary context.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = false;
    return false;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    cachedSoftwareGl = true;
  }
  return cachedSoftwareGl;
}

export function resolveQualityProfile(
  tier: QualityTier,
  isSoftwareGl: boolean,
  maxDeviceAnisotropy = 4,
  isMobile = false,
): QualityProfile {
  const effective: Exclude<QualityTier, 'auto'> =
    tier === 'auto' ? (isSoftwareGl ? 'low' : isMobile ? 'medium' : 'high') : tier;

  if (effective === 'low') {
    return {
      effectiveTier: 'low',
      pixelRatioCap: 1.0,
      antialias: false,
      shadows: false,
      shadowMapSize: 512,
      shadowUpdateIntervalMs: 120,
      anisotropy: 1,
      useAfterDraw: isSoftwareGl,
      maxLights: 2,
    };
  }
  if (effective === 'medium') {
    return {
      effectiveTier: 'medium',
      pixelRatioCap: isSoftwareGl ? 1.0 : isMobile ? 1.35 : 1.5,
      antialias: !isSoftwareGl,
      shadows: !isSoftwareGl,
      shadowMapSize: 512,
      shadowUpdateIntervalMs: isMobile ? 66 : 40,
      anisotropy: Math.min(isMobile ? 2 : 4, Math.max(1, maxDeviceAnisotropy)),
      useAfterDraw: isSoftwareGl,
      maxLights: isMobile ? 2 : 3,
    };
  }
  return {
    effectiveTier: 'high',
    pixelRatioCap: isSoftwareGl ? 1.0 : isMobile ? 1.65 : 2.0,
    antialias: !isSoftwareGl,
    shadows: !isSoftwareGl,
    shadowMapSize: isMobile ? 512 : 1024,
    shadowUpdateIntervalMs: isMobile ? 45 : 25,
    anisotropy: isSoftwareGl ? 1 : Math.max(1, maxDeviceAnisotropy),
    useAfterDraw: isSoftwareGl,
    maxLights: 4,
  };
}

/**
 * Software WebGL frame pacing: waits for GPU/CPU fence completion and yields
 * briefly so the main thread stays responsive for input and UI overlays.
 */
export function afterDraw(gl: WebGLRenderingContext | WebGL2RenderingContext | null, cb: () => void): number {
  if (!gl || !('fenceSync' in gl)) {
    return window.setTimeout(cb, 80);
  }
  const gl2 = gl as WebGL2RenderingContext;
  let sync: WebGLSync | null = null;
  try {
    sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl2.flush();
  } catch {
    return window.setTimeout(cb, 80);
  }
  let timerId = 0;
  const poll = () => {
    try {
      const status = sync ? gl2.getSyncParameter(sync, gl2.SYNC_STATUS) : gl2.ALREADY_SIGNALED;
      if (status === gl2.UNSIGNALED) {
        timerId = window.setTimeout(poll, 5);
        return;
      }
      if (sync) gl2.deleteSync(sync);
    } catch {
      // ignore lost context
    }
    timerId = window.setTimeout(cb, 80);
  };
  timerId = window.setTimeout(poll, 5);
  return timerId;
}
