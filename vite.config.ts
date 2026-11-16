import fs from 'node:fs'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run dev`            → desenvolvimento no computador (modo demonstração)
// `npm run dev:celular`    → HTTPS na rede local, para abrir no iPhone/Android pelo Wi-Fi
// `npm run build`          → PWA de demonstração em dist/
// `npm run build:app`      → PWA de produção (usa a API) em dist/
// `npm run build:single`   → um único HTML de demonstração em dist-single/

/** Cada publicação ganha um nome de cache novo no service worker, e o cache antigo é apagado. */
function swVersion(): Plugin {
  let outDir = 'dist'
  return {
    name: 'cblp-sw-version',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const f = path.resolve(outDir, 'sw.js')
      if (fs.existsSync(f)) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('__BUILD_VERSION__', Date.now().toString(36)))
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), swVersion(), ...(mode === 'single' ? [viteSingleFile()] : []), ...(mode === 'celular' ? [basicSsl({ name: 'cblp-dev' })] : [])],
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787' } },
  preview: { port: 4173 },
  build: {
    outDir: mode === 'single' ? 'dist-single' : 'dist',
    chunkSizeWarningLimit: 700,
    rollupOptions: mode === 'single' ? {} : { output: { manualChunks: { react: ['react', 'react-dom'], vendor: ['zustand', 'qrcode', 'lucide-react'] } } },
  },
}))
