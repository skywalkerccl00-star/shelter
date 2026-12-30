import { registerSW } from 'virtual:pwa-register';
import type { EventBus } from '../core/event-bus';
import type { GameEventMap } from '../types/game';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export class PwaService {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private isInstalled = false;
  private isIOS = false;
  private listeners = new Set<() => void>();
  private bus: EventBus<GameEventMap>;

  constructor(bus: EventBus<GameEventMap>) {
    this.bus = bus;
  }

  init(): void {
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh: () => {
          void updateSW(true);
        },
        onOfflineReady: () => {
          this.bus.emit('toast', { text: '离线资源已就绪，断网也可游玩', kind: 'info' });
        },
        onRegisteredSW: (_swUrl, registration) => {
          if (!registration) return;
          let lastCheck = Date.now();
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState !== 'visible') return;
            if (Date.now() - lastCheck < 30_000) return;
            lastCheck = Date.now();
            void registration.update().catch(() => {});
          });
        },
      });
    } catch {
      // Service worker unsupported in this environment
    }

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    this.isInstalled = isStandalone;
    this.isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);

    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.deferredPrompt = e as BeforeInstallPromptEvent;
      this.notify();
    });

    window.addEventListener('appinstalled', () => {
      this.isInstalled = true;
      this.deferredPrompt = null;
      this.notify();
      this.bus.emit('toast', { text: '已安装到桌面 / 主屏幕！', kind: 'info' });
    });

    window.addEventListener('online', () => {
      this.bus.emit('onlineChanged', { online: true });
      this.bus.emit('toast', { text: '网络已恢复连接', kind: 'info' });
    });

    window.addEventListener('offline', () => {
      this.bus.emit('onlineChanged', { online: false });
    });
  }

  getState() {
    return {
      isInstallable: Boolean(this.deferredPrompt),
      isInstalled: this.isInstalled,
      isIOS: this.isIOS,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    };
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  async promptInstall(): Promise<boolean> {
    if (!this.deferredPrompt) return false;
    await this.deferredPrompt.prompt();
    const { outcome } = await this.deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      this.isInstalled = true;
      this.deferredPrompt = null;
      this.notify();
      return true;
    }
    return false;
  }
}
