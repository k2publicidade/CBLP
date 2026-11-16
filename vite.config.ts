import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run dev`            → desenvolvimento no computador
// `npm run dev:celular`    → HTTPS na rede local, para abrir no iPhone/Android pelo Wi-Fi (PWA exige HTTPS fora do localhost)
// `npm run build`          → PWA instalável em dist/
// `npm run build:single`   → um único HTML de demonstração em dist-single/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'single' ? [viteSingleFile()] : []), ...(mode === 'celular' ? [basicSsl({ name: 'cblp-dev' })] : [])],
  server: { port: 5173 },
  preview: { port: 4173 },
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist' },
}))
