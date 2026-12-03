import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const DAY = 24 * 60 * 60;
/** Set by the Tauri CLI while it builds the Windows desktop app. */
const DESKTOP = !!process.env.TAURI_ENV_PLATFORM;

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // The app shows its own "update ready" notice (src/pwa.ts).
      registerType: 'prompt',
      // No service worker or web manifest in the desktop app.
      disable: DESKTOP,
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'logo.svg'],
      manifest: {
        name: 'Whitebox Gallery',
        short_name: 'Whitebox',
        description: 'Build an art gallery on a 3D grid, hang real paintings from Wikimedia Commons, and walk through it.',
        start_url: './',
        scope: './',
        display: 'standalone',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'any',
        background_color: '#0c0d10',
        theme_color: '#18181a',
        categories: ['games', 'entertainment', 'education'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // The app shell: scripts (three.js is ~1.6 MB), styles, fonts and icons.
        globPatterns: ['**/*.{js,css,html,woff2,png,jpg,svg,ico}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            // Artwork images. Only CORS responses (status 200) are cached:
            // WebGL needs them, and an opaque copy in the cache would break
            // textures for the same URL later.
            urlPattern: ({ url }) => url.hostname === 'thumb.wikimedia.org' || url.hostname === 'upload.wikimedia.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'wikimedia-images',
              expiration: { maxEntries: 600, maxAgeSeconds: 60 * DAY, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Search and lookup results: fresh when online, cached for offline.
            urlPattern: ({ url }) => (url.hostname === 'www.wikidata.org' || url.hostname === 'commons.wikimedia.org') && url.pathname.endsWith('/api.php'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'wikimedia-api',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 200, maxAgeSeconds: 14 * DAY },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  base: './',
  server: { port: 5183 },
  build: {
    chunkSizeWarningLimit: 2500,
    rolldownOptions: {
      output: {
        // Keep three.js in its own long-cached chunk.
        advancedChunks: { groups: [{ name: 'three', test: /node_modules[\/](three|postprocessing|@react-three)/ }] },
      },
    },
  },
});
