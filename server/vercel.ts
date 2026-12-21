// Entrada da API na Vercel. É empacotada em api/_app.mjs (npm run build:vercel): a Vercel não resolve os
// imports sem extensão do código TypeScript, então a função precisa receber um arquivo só.
import { handle } from '@hono/node-server/vercel'
import { Hono } from 'hono'

/** Variáveis sem as quais o app não funciona na Vercel (lá não há disco para guardar banco e arquivos). */
export function missingVars(env: Record<string, string | undefined>): string[] {
  const out: string[] = []
  if (!env.DATABASE_URL && !env.POSTGRES_URL) out.push('DATABASE_URL')
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SESSION_SECRET']) if (!env[k]) out.push(k)
  return out
}

/** Publicado sem configurar: em vez de um erro 500 sem explicação, diz quais variáveis faltam (só os nomes). */
function setupApp(missing: string[]) {
  const app = new Hono()
  app.all('*', (c) => c.json({ ok: false, error: `Falta configurar o servidor. Cadastre na Vercel (Settings → Environment Variables) e publique de novo: ${missing.join(', ')}.`, missing }, 503))
  return app
}

async function build() {
  const missing = missingVars(process.env)
  if (missing.length) return setupApp(missing)
  const [{ config }, { createStorage }, { createBlobs }, { createApp }] = await Promise.all([import('./config'), import('./storage'), import('./blobs'), import('./app')])
  return createApp(createStorage(config), createBlobs(config))
}

export default handle(await build())
