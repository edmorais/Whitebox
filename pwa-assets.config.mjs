import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Generates the app icons in public/ from public/logo.svg.
// Run with: npx pwa-assets-generator
export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0.12, resizeOptions: { background: '#18181a' } },
    apple: { ...minimal2023Preset.apple, padding: 0.12, resizeOptions: { background: '#18181a' } },
  },
  images: ['public/logo.svg'],
});
