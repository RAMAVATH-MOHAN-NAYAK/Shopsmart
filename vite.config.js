import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
const dir = (path) => fileURLToPath(new URL(path, import.meta.url))
export default defineConfig({
  root: dir('./src'),
  build: { outDir: dir('./dist'), emptyOutDir: true, chunkSizeWarningLimit: 900 },
  server: { fs: { allow: [dir('./src'), dir('./shared'), dir('./node_modules')] } },
})
