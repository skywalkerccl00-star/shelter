export type SpecialKey = 'S' | 'P' | 'E' | 'C' | 'I' | 'A' | 'L';
export type Rarity = 'common' | 'rare' | 'legend';
export type DamageType = '物理' | '能量' | '量子';
export type IncidentType = 'raider' | 'fire' | 'roach';
export type QualityTier = 'auto' | 'low' | 'medium' | 'high';
export type CharacterStyle = 'anime' | 'chibi';
export type CharacterAction = 'idle' | 'walk' | 'work' | 'attack' | 'hit' | 'downed' | 'happy';
export type CharacterRenderMode = 'gltf3d' | 'spine2d' | 'procedural3d';
export type ResourceKey = 'power' | 'food' | 'water' | 'stim' | 'radaway';

export interface CharacterManifest {
  id: string;
  displayName: string;
  rigProfile: CharacterStyle | 'creature';
  renderMode: CharacterRenderMode;
  fpsFallback: 'procedural3d' | 'gltf3d';
  assets?: {
    animeGlb?: string;
    chibiGlb?: string;
    spineAtlas?: string;
    spineSkel?: string;
    portraitStatic?: string;
  };
}

export interface RoomTypeConfig {
  id: string;
  name: string;
  icon: string;
  color: string;
  cost: number;
  powerUse: number;
  stat: SpecialKey | null;
  buildable: boolean;
  desc: string;
  produces?: ResourceKey;
  baseYield?: number;
  baseTime?: number;
  popBonus?: number;
  capBonus?: number;
}

export interface WeaponConfig {
  id: string;
  name: string;
  dmg: number;
  atkType: DamageType;
  crit: number;
  cdmg: number;
  icon: string;
  rarity: Rarity;
}

export interface OutfitConfig {
  id: string;
  name: string;
  bonus: Partial<Record<SpecialKey, number>>;
  pdef: number;
  mdef: number;
  color: string;
  stripe: string;
  icon: string;
  rarity: Rarity;
}

export interface PetConfig {
  id: string;
  name: string;
  icon: string;
  desc: string;
  rarity: Rarity;
  dmg: number;
  happy: number;
  hp: number;
  prod: number;
}

export interface OtherConfig {
  id: string;
  name: string;
  icon: string;
  desc: string;
  rarity: Rarity;
  dmg: number;
  happy: number;
  hp: number;
  prod: number;
}

export interface WasteEventConfig {
  txt: string;
  caps: [number, number];
  dmg: [number, number];
  gearChance?: number;
  stim?: number;
  food?: [number, number];
  water?: [number, number];
  power?: [number, number];
}

export interface OutpostConfig {
  id: string;
  name: string;
  dist: number;
  icon: string;
  loot: string;
}

export interface IncidentState {
  type: IncidentType;
  elite?: boolean;
  hp: number;
  maxHp: number;
  shotT?: number;
}

export interface RoomState {
  id: number;
  type: string;
  row: number;
  col: number;
  width: number;
  level: number;
  progress: number;
  ready: boolean;
  rushRisk: number;
  incident: IncidentState | null;
  manualOff?: boolean;
  [key: string]: unknown;
}

export interface WasteState {
  time: number;
  dist: number;
  caps: number;
  stim: number;
  radaway?: number;
  gear: string[];
  logs: string[];
  returning?: boolean;
  returnTime?: number;
  eventTimer?: number;
}

export interface DwellerState {
  id: number;
  name: string;
  gender: 'M' | 'F';
  level: number;
  xp: number;
  hp: number;
  maxHp: number;
  rad: number;
  happy: number;
  special: Record<SpecialKey, number>;
  weapon: string;
  outfit: string;
  pet: string;
  other: string;
  status: 'vault' | 'wasteland' | 'door';
  roomId: number | null;
  homeRoomId?: number | null;
  scheduleId?: string;
  sleeping?: boolean;
  fedTimer?: number;
  restedTimer?: number;
  missedMeals?: number;
  mealGraceTimer?: number;
  mealWindowKey?: string;
  mealPending?: boolean;
  starvedHalf?: boolean;
  recentWasteReturnTimer?: number;
  downed?: boolean;
  downedTimer?: number;
  waste?: WasteState | null;
  legend?: boolean;
  uniqueLook?: string;
  seeleForm?: '01' | '02' | '04';
  [key: string]: unknown;
}

export interface CodexState {
  weapon: string[];
  outfit: string[];
  pet: string[];
  other: string[];
  room: string[];
  dweller: string[];
}

export interface GameState {
  power: number;
  food: number;
  water: number;
  caps: number;
  stim: number;
  radaway: number;
  day: number;
  dayTime?: number;
  pauseDrain?: boolean;
  caravanCooldownSec?: number;
  powerShedLevel?: 0 | 1 | 2 | 3;
  schedules?: unknown[];
  lunchboxes?: number;
  lastSaveTime?: number;
  rooms: RoomState[];
  dwellers: DwellerState[];
  invWeapons: string[];
  invOutfits: string[];
  invPets: string[];
  invOthers: string[];
  unlockedOutposts: string[];
  codex?: CodexState;
  quests?: unknown[];
  [key: string]: unknown;
}

export interface OfflineReport {
  elapsedSec: number;
  capped: boolean;
  gains: {
    power: number;
    food: number;
    water: number;
    stim: number;
    radaway: number;
    caps: number;
  };
  wasteSummary: {
    distanceKm: number;
    events: number;
    caps: number;
    returned: string[];
    gearDrops: string[];
  };
}

export interface SaveEnvelope {
  schemaVersion: number;
  appVersion: string;
  savedAt: number;
  checksum: string;
  payload: GameState;
}

export interface UserSettings {
  qualityTier: QualityTier;
  characterStyle: CharacterStyle;
  muted: boolean;
}

export interface BackupSlotInfo {
  slot: string;
  label: string;
  savedAt: number;
  day: number;
  caps: number;
  pop: number;
  valid: boolean;
}

export interface GameEventMap {
  toast: { text: string; kind?: 'info' | 'warn' | 'danger' };
  sfx: { name: 'click' | 'collect' | 'build' | 'upgrade' | 'shot' | 'alarm' | 'boxOpen' | 'error' };
  stateChanged: { reason: string };
  saveRequested: { immediate?: boolean };
  saveRecovered: { source: string; migratedFrom?: number };
  saveFailed: { reason: string };
  qualityChanged: { tier: QualityTier; isSoftwareGl: boolean };
  characterStyleChanged: { style: CharacterStyle };
  onlineChanged: { online: boolean };
  incidentStarted: { roomId: number; type: IncidentType; elite: boolean };
  dwellerDowned: { dwellerId: number; name: string };
  outpostUnlocked: { id: string; name: string; dist: number };
}
