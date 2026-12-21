import { defineConfig, devices } from '@playwright/test'

// Ponta a ponta no modo produção: app compilado para usar a API + servidor real (dados de demonstração).
export default defineConfig({
  testDir: './e2e-server',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8790', trace: 'off', locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'iPhone 15', use: { ...devices['iPhone 15'] } },
    { name: 'Pixel 7', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'rm -rf data/e2e.json data/e2e.files.json data/e2e.extra.json data/e2e-uploads && npx vite build --mode server && PORT=8790 DATA_FILE=data/e2e.json UPLOAD_DIR=data/e2e-uploads DEMO_DATA=true SHOW_CODES=true APP_ENV=homologacao NODE_ENV=test node --import tsx server/index.ts',
    url: 'http://127.0.0.1:8790/api/health',
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
