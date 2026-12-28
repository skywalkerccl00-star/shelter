export type HudViewMode = 'management' | 'inspector_3d' | 'fps' | 'observer';

export interface SkyWeatherState {
  dayProgress: number;
  isDay: boolean;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  horizonHazeColor: string;
  duneColor: string;
  dustAlpha: number;
  nightGlowFactor: number;
  starAlpha: number;
  sunXNorm: number;
  sunYNorm: number;
  ambientSkyHex: number;
  ambientGroundHex: number;
  ambientIntensity: number;
  keyLightHex: number;
  keyLightIntensity: number;
  rimLightIntensity: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function lerpHex(a: number, b: number, t: number): number {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return (lerpChannel(ar, br, t) << 16) | (lerpChannel(ag, bg, t) << 8) | lerpChannel(ab, bb, t);
}

function hexToCss(hex: number): string {
  return '#' + hex.toString(16).padStart(6, '0');
}

/**
 * Pure day/night sky & 3D directional lighting synchronizer calibrated for
 * THREE.sRGBEncoding + THREE.NoToneMapping.
 */
export function computeSkyWeatherState(dayTimeSec: number, dayDurationSec = 180): SkyWeatherState {
  const dur = Math.max(10, dayDurationSec);
  const dp = ((dayTimeSec % dur) + dur) % dur / dur;
  const isDay = dp < 0.72;

  // Smooth sun elevation factor within day (0 at dawn/dusk -> 1 at noon)
  let dayPeak = 0;
  if (isDay) {
    dayPeak = Math.sin((dp / 0.72) * Math.PI);
  }
  const duskBlend = isDay ? clamp01(1 - dayPeak * 1.45) : 0;

  let skyTopHex: number;
  let skyMidHex: number;
  let skyHorizonHex: number;
  let horizonHazeColor: string;
  let duneColor: string;
  let dustAlpha: number;
  let nightGlowFactor: number;
  let starAlpha: number;

  if (isDay) {
    skyTopHex = lerpHex(0x16262e, 0x1b202b, duskBlend);
    skyMidHex = lerpHex(0x284752, 0x45353c, duskBlend);
    skyHorizonHex = lerpHex(0xc88a55, 0xa8643a, duskBlend);
    horizonHazeColor = duskBlend > 0.45 ? 'rgba(245, 158, 92, 0.24)' : 'rgba(250, 205, 120, 0.26)';
    duneColor = duskBlend > 0.45 ? 'rgba(68, 52, 42, 0.56)' : 'rgba(84, 66, 44, 0.48)';
    dustAlpha = 0.22 + duskBlend * 0.14;
    nightGlowFactor = clamp01(0.06 + duskBlend * 0.52);
    starAlpha = duskBlend * 0.25;
  } else {
    const nightPhase = (dp - 0.72) / 0.28;
    const nightDeep = Math.sin(nightPhase * Math.PI);
    skyTopHex = lerpHex(0x0b1622, 0x060b12, nightDeep);
    skyMidHex = lerpHex(0x142736, 0x0d1b28, nightDeep);
    skyHorizonHex = lerpHex(0x293b44, 0x16242b, nightDeep);
    horizonHazeColor = 'rgba(110, 160, 168, 0.12)';
    duneColor = 'rgba(22, 31, 34, 0.68)';
    dustAlpha = 0.1;
    nightGlowFactor = clamp01(0.68 + 0.32 * nightDeep);
    starAlpha = 0.45 + 0.45 * nightDeep;
  }

  const sunXNorm = clamp01(0.14 + dp * 0.72);
  const sunYNorm = clamp01(0.24 + Math.abs(dp - 0.35) * 0.42);

  // Calibrated lighting envelope for sRGB + NoToneMapping (never washes out indoor rooms)
  const ambientSkyHex = isDay ? lerpHex(0xdbeafe, 0xfed7aa, duskBlend * 0.75) : 0x94a3b8;
  const ambientGroundHex = isDay ? 0x1e293b : 0x0f172a;
  const ambientIntensity = isDay ? 0.125 + dayPeak * 0.02 : 0.11;
  const keyLightHex = isDay ? lerpHex(0xfff7ed, 0xfdba74, duskBlend * 0.7) : 0xbfdbfe;
  const keyLightIntensity = isDay ? 0.21 + dayPeak * 0.035 : 0.16;
  const rimLightIntensity = isDay ? 0.08 : 0.06;

  return {
    dayProgress: dp,
    isDay,
    skyTop: hexToCss(skyTopHex),
    skyMid: hexToCss(skyMidHex),
    skyHorizon: hexToCss(skyHorizonHex),
    horizonHazeColor,
    duneColor,
    dustAlpha,
    nightGlowFactor,
    starAlpha,
    sunXNorm,
    sunYNorm,
    ambientSkyHex,
    ambientGroundHex,
    ambientIntensity,
    keyLightHex,
    keyLightIntensity,
    rimLightIntensity,
  };
}
