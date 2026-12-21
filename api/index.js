// Função da Vercel: toda requisição /api/* chega aqui (vercel.json reescreve para esta rota).
// O PWA (pasta dist) é entregue pela própria Vercel como arquivos estáticos.
// O código é server/vercel.ts, empacotado em _app.mjs na instalação (npm run build:vercel).
export { default } from './_app.mjs'

// O Hono lê o corpo da requisição diretamente.
export const config = { api: { bodyParser: false } }
