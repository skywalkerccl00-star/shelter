import '../css/main.css';
import '../css/modals.css';

import { EventBus } from './core/event-bus';
import { FixedTimestepLoop } from './core/fixed-loop';
import * as coreRules from './core/rules';
import { SaveRepository } from './core/save-repository';
import { PwaService } from './services/pwa';
import { initLocalVendors } from './services/vendor';
import { mountQualityAndPwaUI } from './ui/quality-control';
import { mountSaveManagerUI } from './ui/save-manager';
import { hydrateVaultIcons, vtIconsApi } from './ui/icons';
import type { GameEventMap } from './types/game';
import { bootVaultRuntime } from './runtime/vault-runtime.js';
import { computeSkyWeatherState } from './core/sky-weather';

// 0. Self-heal stale dynamic chunk loads after new GitHub Pages deployments
window.addEventListener('vite:preloadError', () => {
  const key = 'vault42_preload_reload_at';
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last > 10_000) {
    sessionStorage.setItem(key, String(Date.now()));
    window.location.reload();
  }
});

// 1. Hydrate offline-safe Vault-Tec inline SVG icons in static DOM
hydrateVaultIcons(document);

// 1. Mount pinned local npm vendors (Three.js r128 + GLTFLoader + Spine 4.1.56)
const { THREE } = initLocalVendors();

// 2. Initialize decoupled core infrastructure
const bus = new EventBus<GameEventMap>();
const saveRepo = new SaveRepository();
const fixedLoop = new FixedTimestepLoop({
  stepSize: 1 / 30,
  maxFrameDt: 0.05,
  maxStepsPerFrame: 6,
});
const pwa = new PwaService(bus);
pwa.init();

// 3. Toast presentation subscriber (decoupled from simulation logic)
function renderToast(text: string, kind: 'info' | 'warn' | 'danger' = 'info') {
  const wrap = document.getElementById('toasts');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast' + (kind === 'warn' ? ' warn' : kind === 'danger' ? ' danger' : '');
  el.textContent = text;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

bus.on('toast', ({ text, kind }) => renderToast(text, kind));
bus.on('saveRecovered', ({ source, migratedFrom }) => {
  if (source === 'legacy') {
    renderToast('已自动将旧版存档（v3）迁移至新版结构，并保留原始快照', 'info');
  } else if (source === 'backup' || source === 'pre_migration') {
    renderToast(`主存档损坏，已自动从历史备份恢复${migratedFrom ? `（v${migratedFrom} → v4）` : ''}`, 'warn');
  }
});

// 4. Boot game runtime wired to typed core & modular 3D engine
const initialSettings = saveRepo.loadSettings();
const runtime = bootVaultRuntime({
  THREE,
  bus,
  saveRepo,
  fixedLoop,
  coreRules,
  skyWeather: { computeSkyWeatherState },
  vtIcons: vtIconsApi,
  initialQualityTier: initialSettings.qualityTier,
  initialCharacterStyle: initialSettings.characterStyle,
});

// 5. Mount modular UI overlays (Save Manager, Quality Tier, PWA Install, Offline Banner)
const saveManager = mountSaveManagerUI(saveRepo, bus, {
  getState: runtime.getState,
  applyState: runtime.applyState,
  requestReset: runtime.requestReset,
});

document.getElementById('btnSaveMgr')?.addEventListener('click', () => {
  bus.emit('sfx', { name: 'click' });
  runtime.closeAllMainModals?.('saveModal');
  saveManager.open();
});

mountQualityAndPwaUI(
  saveRepo,
  pwa,
  bus,
  tier => {
    runtime.applyQualityTier(tier);
  },
  style => {
    runtime.setCharacterStyle(style);
  },
);

(window as unknown as { __vault42MarkBooted?: () => void }).__vault42MarkBooted?.();
