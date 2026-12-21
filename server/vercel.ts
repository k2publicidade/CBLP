// Entrada da API na Vercel. É empacotada em api/_app.mjs (npm run build:vercel): a Vercel não resolve os
// imports sem extensão do código TypeScript, então a função precisa receber um arquivo só.
import { handle } from '@hono/node-server/vercel'
import { config } from './config'
import { createStorage } from './storage'
import { createBlobs } from './blobs'
import { createApp } from './app'

export default handle(createApp(createStorage(config), createBlobs(config)))
