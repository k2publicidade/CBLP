// Configuração por variáveis de ambiente. Valores sensíveis nunca ficam no código.
const env = process.env
const prod = env.NODE_ENV === 'production'

function required(name: string, fallbackInDev: string): string {
  const v = env[name]
  if (v) return v
  if (prod) throw new Error(`Variável de ambiente obrigatória ausente: ${name}`)
  return fallbackInDev
}

export const config = {
  prod,
  port: Number(env.PORT ?? 8787),
  /** Ambiente: 'producao' (dados reais) ou 'homologacao' (testes, pode ter dados de demonstração). */
  appEnv: (env.APP_ENV ?? (prod ? 'producao' : 'desenvolvimento')) as 'producao' | 'homologacao' | 'desenvolvimento',
  /** DATABASE_URL, ou POSTGRES_URL criada pela integração Supabase da Vercel (pooler, porta 6543). */
  databaseUrl: env.DATABASE_URL || env.POSTGRES_URL || '',
  dataFile: env.DATA_FILE ?? 'data/db.json',
  uploadDir: env.UPLOAD_DIR ?? 'uploads',
  supabaseUrl: env.SUPABASE_URL ?? '',
  supabaseKey: env.SUPABASE_SERVICE_ROLE_KEY ?? '',
  bucket: env.SUPABASE_BUCKET ?? 'arquivos',
  sessionSecret: required('SESSION_SECRET', 'dev-secret-troque-em-producao-0123456789abcdef'),
  /** O servidor está atrás de um proxy que informa o IP de quem acessa? Na Vercel, sempre. Em outros casos, só com TRUST_PROXY=true. */
  trustProxy: !!env.VERCEL || env.TRUST_PROXY === 'true',
  publicUrl: (env.PUBLIC_URL ?? (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : `http://localhost:${env.PORT ?? 8787}`)).replace(/\/$/, ''),
  /** Outras origens autorizadas (ex.: endereço *.vercel.app além do domínio próprio). */
  allowedOrigins: [...(env.ALLOWED_ORIGINS ?? '').split(','), env.VERCEL_URL ? `https://${env.VERCEL_URL}` : '', env.VERCEL_BRANCH_URL ? `https://${env.VERCEL_BRANCH_URL}` : ''].map((s) => s.trim()).filter(Boolean),
  smtp: { host: env.SMTP_HOST ?? '', port: Number(env.SMTP_PORT ?? 587), user: env.SMTP_USER ?? '', pass: env.SMTP_PASS ?? '', from: env.MAIL_FROM ?? 'App CBLP <nao-responda@cblp.org.br>' },
  /** Primeiro gestor, criado automaticamente num banco novo. */
  admin: { email: env.ADMIN_EMAIL ?? '', name: env.ADMIN_NAME ?? 'Gestor CBLP' },
  /** Carrega os dados fictícios de demonstração (só em homologação). */
  demoData: env.DEMO_DATA === 'true',
  /** Homologação para demonstrar ao cliente: mostra o código de acesso na tela. Nunca vale em produção. */
  showCodes: env.SHOW_CODES === 'true' && (env.APP_ENV ?? '') !== 'producao',
  staticDir: env.STATIC_DIR ?? 'dist',
  /** Testes automatizados: sem intervalo entre códigos nem limite por IP. */
  testMode: env.NODE_ENV === 'test',
}

export const isDevMail = () => !config.smtp.host
