/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const resolve = (...parts: string[]) => fileURLToPath(new URL(parts.join('/'), import.meta.url))

// Multi-entry build: three HTML pages (popup, challenge, options) plus the
// MV3 service worker, which must land at a stable path referenced by the
// manifest. The service worker is built as an ES module ("type": "module" in
// the manifest), so static imports of shared chunks are allowed.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': resolve('src') },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      input: {
        popup: resolve('popup.html'),
        challenge: resolve('challenge.html'),
        options: resolve('options.html'),
        background: resolve('src/background/index.ts'),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
