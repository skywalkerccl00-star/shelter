import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  publicDir: 'public',
  server: {
    port: 3000,
    host: '0.0.0.0',
    hmr: false,
    ws: false,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/three')) return 'vendor-three';
          if (id.includes('node_modules/@esotericsoftware')) return 'vendor-spine';
          if (id.includes('/src/render3d/rooms/')) return 'vault-rooms3d';
          return undefined;
        },
      },
    },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'icon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
        'assets/spine/SeeleSpine01.atlas',
        'assets/spine/SeeleSpine01.skel',
        'assets/spine/SeeleSpine01.webp',
        'assets/spine/SeeleSpine02.atlas',
        'assets/spine/SeeleSpine02.skel',
        'assets/spine/SeeleSpine02.webp',
        'assets/spine/SeeleSpine03.atlas',
        'assets/spine/SeeleSpine03.skel',
        'assets/spine/SeeleSpine03.webp',
        'assets/spine/SeeleSpine04.atlas',
        'assets/spine/SeeleSpine04.skel',
        'assets/spine/SeeleSpine04.webp',
      ],
      manifest: {
        id: '/',
        name: '避难所 42 号 · Vault 42',
        short_name: 'Vault 42',
        description: '复古地下避难所经营游戏：实时电梯通行、废土探险、属性克制与离线安全结算。',
        theme_color: '#0B0F19',
        background_color: '#0B0F19',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,atlas,skel,woff,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      },
      devOptions: {
        enabled: true,
        type: 'module',
      },
    }),
  ],
});
