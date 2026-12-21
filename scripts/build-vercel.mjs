// Build da Vercel. Sem nenhuma chave do servidor cadastrada, publica a demonstração (dados de exemplo no navegador)
// em vez de um app que não abre. Com as chaves, publica o sistema ligado ao banco. Se faltar só parte delas,
// publica o sistema mesmo assim: a tela e /api/health dizem quais faltam.
import { execSync } from 'node:child_process'

const e = process.env
const chaves = ['DATABASE_URL', 'POSTGRES_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SESSION_SECRET'].filter((k) => e[k])
const servidor = chaves.length > 0 || e.APP_ENV === 'producao'
console.log(servidor ? 'Publicando o sistema ligado ao banco.' : 'Nenhuma chave do servidor cadastrada: publicando a demonstração.')
execSync(`npm run ${servidor ? 'build:app' : 'build'}`, { stdio: 'inherit' })
