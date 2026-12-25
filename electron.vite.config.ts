import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'
export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: { index: resolve('src/main/index.ts'), host: resolve('src/agent-host/index.ts') },
        output: { entryFileNames: '[name].js' },
      },
    },
  },
  preload: { build: { rollupOptions: { output: { entryFileNames: '[name].js', format: 'cjs' } } } },
  renderer: {
    plugins: [react()],
    publicDir: resolve('public'),
    build: { rollupOptions: { input: resolve('src/renderer/index.html') } },
  },
})
