import type { EventBus } from '../core/event-bus';
import type { FixedTimestepLoop } from '../core/fixed-loop';
import type * as CoreRules from '../core/rules';
import type { SaveRepository } from '../core/save-repository';
import type { ThreeWithLoaders } from '../services/vendor';
import type { CharacterStyle, GameEventMap, GameState, QualityTier } from '../types/game';
import type { computeSkyWeatherState } from '../core/sky-weather';
import type { VtIconsApi } from '../ui/icons';

export interface VaultRuntimeDeps {
  THREE: ThreeWithLoaders;
  bus: EventBus<GameEventMap>;
  saveRepo: SaveRepository;
  fixedLoop: FixedTimestepLoop;
  coreRules: typeof CoreRules;
  skyWeather?: {
    computeSkyWeatherState: typeof computeSkyWeatherState;
  };
  vtIcons?: VtIconsApi;
  initialQualityTier: QualityTier;
  initialCharacterStyle: CharacterStyle;
}

export interface VaultRuntimeHandle {
  getState: () => GameState;
  applyState: (nextState: GameState) => void;
  requestReset: () => void;
  applyQualityTier: (tier: QualityTier) => unknown;
  setCharacterStyle: (style: CharacterStyle) => CharacterStyle;
  closeAllMainModals?: (exceptId?: string | null) => void;
}

export function bootVaultRuntime(deps: VaultRuntimeDeps): VaultRuntimeHandle;
