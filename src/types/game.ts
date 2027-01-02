export type SpecialKey = 'S' | 'P' | 'E' | 'C' | 'I' | 'A' | 'L';
export type Rarity = 'common' | 'rare' | 'legend';
export type DamageType = '物理' | '能量' | '量子';
export type IncidentType = 'raider' | 'fire' | 'roach';
export type QualityTier = 'auto' | 'low' | 'medium' | 'high';
export type CharacterStyle = 'anime' | 'chibi';
export type CharacterAction = 'idle' | 'walk' | 'work' | 'attack' | 'hit' | 'downed' | 'happy';
export type CharacterRenderMode = 'gltf3d' | 'spine2d' | 'procedural3d';
export type ResourceKey = 'power' | 'food' | 'water' | 'stim' | 'radaway';
export type WeaponRangeType = '近战' | '远程';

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
  rangeType?: WeaponRangeType;
  baseAtkSpeed?: number;
  crit: number;
  cdmg: number;
  icon: string;
  rarity: Rarity;
}

export interface EnemyCodexConfig {
  id: 'raider' | 'raider_elite' | 'roach' | 'fire' | 'ghoul';
  name: string;
  category: string;
  counterHint: string;
  unlockHint: string;
  rarity: Rarity;
  danger: string;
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

export type ZombieVariant = 'walker' | 'runner' | 'brute' | 'alpha';

export interface IncidentState {
  type: IncidentType;
  elite?: boolean;
  zombieVariant?: ZombieVariant;
  escortEvent?: boolean;
  hp: number;
  maxHp: number;
  shotT?: number;
  turretTimers?: number[];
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
  doorWeapons?: string[];
  /** Expansion room state fields (optional for backward compatibility) */
  mode?: string;
  hygiene?: number;
  wilted?: boolean;
  droughtSec?: number;
  unpoweredSec?: number;
  armoryFocus?: 'balanced' | 'P' | 'A';
  liveFire?: boolean;
  craftRecipeId?: string;
  craftProgress?: number;
  computeBoost?: boolean;
  jamTimer?: number;
  overheatTimer?: number;
  hp?: number;
  maxHp?: number;
  damaged?: boolean;
  /** PRD8-14: Equipment aging (distinct from post-incident damaged) */
  aged?: boolean;
  agedProg?: number;
  manualMaintCd?: number;
  /** PRD8-14: Household trash level (0..3) */
  trashCount?: number;
  manualCleanCd?: number;
  /** PRD8-13: Motion-sensor visual lighting state */
  lightOn?: boolean;
  lightOffTimer?: number;
  lightLevel?: number;
  hvacOverride?: 'auto' | 'heating' | 'cooling';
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
  detained?: boolean;
  cleanTimer?: number;
  travelTargetRoomId?: number | null;
  stimpakCooldown?: number;
  medbayPatient?: boolean;
  medbayReturnRoomId?: number | null;
  medbayWaiting?: boolean;
  [key: string]: unknown;
}

export interface CodexState {
  weapon: string[];
  outfit: string[];
  pet: string[];
  other: string[];
  room: string[];
  dweller: string[];
  enemy?: string[];
}

export interface InventoryMaterials {
  rawFood: number;
  ammo9mm: number;
  ammo556: number;
  computeUnit: number;
  scrapMetal: number;
  recycledPlastic: number;
  wasteScrap?: number;
}

export type RadioGachaOutcome = 'fail' | 'common' | 'rare' | 'legend';

export interface RadioGachaHistoryItem {
  day: number;
  timeText: string;
  outcome: RadioGachaOutcome;
  dwellerName?: string;
  capsSpent: number;
  usedComputeBoost?: boolean;
}

export interface RadioGachaState {
  totalPulls: number;
  failStreak: number;
  rarePityCounter: number;
  cooldownSec: number;
  history: RadioGachaHistoryItem[];
}

export interface PrisonDetainRecord {
  dwellerId: number;
  prisonRoomId: number;
  detainedAtDay: number;
  reason: string;
  lockdown: boolean;
}

export interface WorkshopRecipeConfig {
  id: string;
  name: string;
  minLevel: number;
  minCells?: number;
  hours: number;
  cost: {
    scrapMetal?: number;
    recycledPlastic?: number;
    computeUnit?: number;
    caps?: number;
    btc?: number;
  };
  output:
    | { kind: 'ammo9mm'; amount: number }
    | { kind: 'ammo556'; amount: number }
    | { kind: 'weapon'; weaponId: string };
}

export type ForecourtZoneId = 'defense' | 'loading' | 'vehicle';

export type ForecourtAutoItemKey = 'food' | 'water' | 'rawFood' | 'ammo9mm' | 'ammo556' | 'stim';

export interface ForecourtState {
  defenseLevel: 1 | 2 | 3;
  loadingLevel: 1 | 2 | 3;
  vehicleLevel: 1 | 2 | 3;
  caravanDocked: boolean;
  caravanStaySec: number;
  caravanEtaSec: number;
  caravanAutoSupply: boolean;
  caravanThresholdPct: number;
  caravanAutoItems: ForecourtAutoItemKey[];
  lastAutoSupplyText?: string;
  totalDeliveries: number;
  totalCapsSpent: number;
  discountPct?: number;
  discountTimerSec?: number;
}

export interface GameState {
  power: number;
  food: number;
  water: number;
  caps: number;
  btc?: number;
  btcRate?: number;
  btcRateDay?: number;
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
  materials?: InventoryMaterials;
  radioGacha?: RadioGachaState;
  prisonState?: Record<string, PrisonDetainRecord>;
  rawEatDay?: number;
  rawEatCount?: number;
  unlockedOutposts: string[];
  codex?: CodexState;
  quests?: unknown[];
  forecourt?: ForecourtState;
  tempC?: number;
  strataMilestones?: string[];
  waterSavingMode?: boolean;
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
    rawFood?: number;
    ammo9mm?: number;
    ammo556?: number;
    computeUnit?: number;
    scrapMetal?: number;
    recycledPlastic?: number;
    btc?: number;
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
