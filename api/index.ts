// Função da Vercel: toda requisição /api/* chega aqui (vercel.json reescreve para esta rota).
// O PWA (pasta dist) é entregue pela própria Vercel como arquivos estáticos.
import { handle } from '@hono/node-server/vercel'
import { config as appConfig } from '../server/config'
import { createStorage } from '../server/storage'
import { createBlobs } from '../server/blobs'
import { createApp } from '../server/app'

// O Hono lê o corpo da requisição diretamente.
export const config = { api: { bodyParser: false } }

const app = createApp(createStorage(appConfig), createBlobs(appConfig))

export default handle(app)
