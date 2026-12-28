import type { EventBus } from '../core/event-bus';
import type { SaveRepository } from '../core/save-repository';
import type { PwaService } from '../services/pwa';
import type { CharacterStyle, GameEventMap, QualityTier } from '../types/game';
import { detectMobileDevice, detectSoftwareWebGL } from '../render3d/quality';
import { vtIcon } from './icons';

const STYLE_LABELS: Record<CharacterStyle, string> = {
  anime: '动漫',
  chibi: 'Q版',
};

const TIER_LABELS: Record<QualityTier, string> = {
  auto: '自动',
  low: '省电',
  medium: '均衡',
  high: '极致',
};

const TIER_ORDER: QualityTier[] = ['auto', 'low', 'medium', 'high'];

export function mountQualityAndPwaUI(
  saveRepo: SaveRepository,
  pwa: PwaService,
  bus: EventBus<GameEventMap>,
  onQualityChange: (tier: QualityTier, isSoftwareGl: boolean) => void,
  onCharacterStyleChange?: (style: CharacterStyle) => void,
) {
  const isSoftwareGl = detectSoftwareWebGL();
  const isMobile = detectMobileDevice();
  let currentTier: QualityTier = saveRepo.loadSettings().qualityTier;
  let currentStyle: CharacterStyle = saveRepo.loadSettings().characterStyle;

  const btnQuality = document.getElementById('btnQualityTier');
  const btnCharStyle = document.getElementById('btnCharStyle');
  const btnInstall = document.getElementById('btnPwaInstall');
  const btnTitleInstall = document.getElementById('btnTitlePwaInstall');
  const iosModal = document.getElementById('iosInstallModal');
  const btnCloseIos = document.getElementById('btnCloseIosInstall');
  const offlineBanner = document.getElementById('offlineBanner');

  function syncQualityLabel() {
    if (!btnQuality) return;
    const tag = currentTier === 'auto'
      ? `自动(${isSoftwareGl ? '省电' : isMobile ? '均衡' : '极致'})`
      : TIER_LABELS[currentTier];
    btnQuality.innerHTML = `${vtIcon('gauge')} 画质: ${tag}`;
  }

  function applyTier(next: QualityTier, notify: boolean) {
    currentTier = next;
    const settings = saveRepo.loadSettings();
    saveRepo.saveSettings({ ...settings, qualityTier: next });
    syncQualityLabel();
    onQualityChange(next, isSoftwareGl);
    bus.emit('qualityChanged', { tier: next, isSoftwareGl });
    if (notify) {
      bus.emit('toast', { text: `画质档位已切换为：${TIER_LABELS[next]}`, kind: 'info' });
    }
  }

  function syncStyleLabel() {
    if (!btnCharStyle) return;
    btnCharStyle.innerHTML = `${vtIcon('user')} 比例: ${STYLE_LABELS[currentStyle]}`;
  }

  function applyCharacterStyle(next: CharacterStyle, notify: boolean) {
    currentStyle = next;
    const settings = saveRepo.loadSettings();
    saveRepo.saveSettings({ ...settings, characterStyle: next });
    syncStyleLabel();
    onCharacterStyleChange?.(next);
    bus.emit('characterStyleChanged', { style: next });
    if (notify) {
      bus.emit('toast', {
        text: `全所人物比例已切换为：${next === 'chibi' ? 'Q版 2.5头身' : '动漫等身'}`,
        kind: 'info',
      });
    }
  }

  btnQuality?.addEventListener('click', () => {
    const idx = TIER_ORDER.indexOf(currentTier);
    const next = TIER_ORDER[(idx + 1) % TIER_ORDER.length];
    bus.emit('sfx', { name: 'click' });
    applyTier(next, true);
  });

  btnCharStyle?.addEventListener('click', () => {
    const next: CharacterStyle = currentStyle === 'anime' ? 'chibi' : 'anime';
    bus.emit('sfx', { name: 'click' });
    applyCharacterStyle(next, true);
  });

  function syncInstallBtn() {
    const st = pwa.getState();
    const targets = [btnInstall, btnTitleInstall].filter(Boolean) as HTMLElement[];
    for (const el of targets) {
      if (st.isInstalled) {
        el.style.display = 'none';
        continue;
      }
      if (st.isInstallable) {
        el.style.display = 'flex';
        el.innerHTML = el === btnTitleInstall
          ? `${vtIcon('phone')} 安装为独立应用`
          : `${vtIcon('phone')} 安装应用`;
        continue;
      }
      if (st.isIOS) {
        el.style.display = 'flex';
        el.innerHTML = el === btnTitleInstall
          ? `${vtIcon('phone')} 添加到主屏幕（像 App 一样打开）`
          : `${vtIcon('phone')} 添加到主屏`;
        continue;
      }
      el.style.display = 'none';
    }
  }

  async function triggerInstall() {
    bus.emit('sfx', { name: 'click' });
    const st = pwa.getState();
    if (st.isInstallable) {
      await pwa.promptInstall();
      return;
    }
    if (st.isIOS) {
      iosModal?.classList.add('show');
    }
  }

  btnInstall?.addEventListener('click', triggerInstall);
  btnTitleInstall?.addEventListener('click', triggerInstall);

  btnCloseIos?.addEventListener('click', () => {
    iosModal?.classList.remove('show');
  });
  iosModal?.addEventListener('click', e => {
    if (e.target === iosModal) iosModal.classList.remove('show');
  });

  function syncOffline(online: boolean) {
    if (!offlineBanner) return;
    offlineBanner.style.display = online ? 'none' : 'flex';
  }

  bus.on('onlineChanged', ({ online }) => syncOffline(online));
  pwa.subscribe(syncInstallBtn);

  syncQualityLabel();
  syncStyleLabel();
  syncInstallBtn();
  syncOffline(pwa.getState().isOnline);

  return {
    getTier: () => currentTier,
    getCharacterStyle: () => currentStyle,
    isSoftwareGl: () => isSoftwareGl,
    applyCurrent: () => applyTier(currentTier, false),
  };
}
