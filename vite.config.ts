import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
