import { defineConfig, devices } from '@playwright/test'

// Testes do app no computador e em perfis reais de celular:
// iPhone → WebKit (mesmo motor do Safari no iOS) · Android → Chromium (mesmo motor do Chrome no Android).
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://127.0.0.1:4174',
    trace: 'off',
    screenshot: 'only-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    // Sem a abertura animada na frente dos testes; o teste dela religa o movimento.
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'iPhone 15', testMatch: 'mobile.spec.ts', use: { ...devices['iPhone 15'] } },
    { name: 'iPhone SE', testMatch: 'mobile.spec.ts', use: { ...devices['iPhone SE'] } },
    { name: 'Pixel 7', testMatch: 'mobile.spec.ts', use: { ...devices['Pixel 7'] } },
    { name: 'Galaxy S9+', testMatch: 'mobile.spec.ts', use: { ...devices['Galaxy S9+'] } },
    { name: 'PC', testMatch: 'desktop.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'Notebook', testMatch: 'desktop.spec.ts', use: { ...devices['Desktop Chrome'], viewport: { width: 1100, height: 720 } } },
  ],
  webServer: {
    // Modo demonstração, numa pasta e porta próprias (não mistura com o build de produção)
    command: 'npx vite build --outDir dist-demo && npx vite preview --outDir dist-demo --host 127.0.0.1 --port 4174 --strictPort',
    url: 'http://127.0.0.1:4174',
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
