import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ErrorBoundary } from './ui/ErrorBoundary'
import './styles.css'
import { useApp } from './data/store'
import { startHistory, useNav } from './nav'

startHistory()
// Só no desenvolvimento: permite abrir uma tela direto pelo console e pelos roteiros de captura.
if (import.meta.env.DEV) Object.assign(window, { cblp: { useApp, useNav } })

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)

// PWA: registra o service worker quando servido pelo próprio domínio (ignorado em ambientes que não permitem).
const secure = location.protocol === 'https:' || location.hostname === 'localhost'
if ('serviceWorker' in navigator && secure && !location.hostname.endsWith('claude.ai') && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    // Nova versão publicada: ativa na próxima abertura do app.
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', () => {}))
  }).catch(() => {})
}
