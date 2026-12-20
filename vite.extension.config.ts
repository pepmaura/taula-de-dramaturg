import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';

function copyExtensionAssets() {
  return {
    name: 'copy-extension-assets',
    closeBundle() {
      const outDir = resolve(__dirname, 'dist-extension');
      const iconsOut = resolve(outDir, 'icons');
      if (!existsSync(iconsOut)) mkdirSync(iconsOut, { recursive: true });
      copyFileSync(resolve(__dirname, 'extension/manifest.json'), resolve(outDir, 'manifest.json'));
      for (const size of [16, 48, 128]) {
        const src = resolve(__dirname, `public/icons/icon-${size}.png`);
        if (existsSync(src)) {
          copyFileSync(src, resolve(iconsOut, `icon-${size}.png`));
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), copyExtensionAssets()],
  base: './',
  publicDir: false,
  build: {
    outDir: 'dist-extension',
    emptyOutDir: true,
    target: 'esnext',
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        'service-worker': resolve(__dirname, 'extension/service-worker.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === 'service-worker' ? 'service-worker.js' : 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});
