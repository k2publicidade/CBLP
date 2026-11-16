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
  databaseUrl: env.DATABASE_URL ?? '',
  dataFile: env.DATA_FILE ?? 'data/db.json',
  uploadDir: env.UPLOAD_DIR ?? 'uploads',
  sessionSecret: required('SESSION_SECRET', 'dev-secret-troque-em-producao-0123456789abcdef'),
  publicUrl: (env.PUBLIC_URL ?? `http://localhost:${env.PORT ?? 8787}`).replace(/\/$/, ''),
  /** Origens extras autorizadas a chamar a API com cookie (ex.: app hospedado em outro domínio). */
  allowedOrigins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  smtp: { host: env.SMTP_HOST ?? '', port: Number(env.SMTP_PORT ?? 587), user: env.SMTP_USER ?? '', pass: env.SMTP_PASS ?? '', from: env.MAIL_FROM ?? 'App CBLP <nao-responda@cblp.org.br>' },
  /** Primeiro gestor, criado automaticamente num banco novo. */
  admin: { email: env.ADMIN_EMAIL ?? '', name: env.ADMIN_NAME ?? 'Gestor CBLP' },
  /** Carrega os dados fictícios de demonstração (só em homologação). */
  demoData: env.DEMO_DATA === 'true',
  staticDir: env.STATIC_DIR ?? 'dist',
  /** Testes automatizados: sem intervalo entre códigos nem limite por IP. */
  testMode: env.NODE_ENV === 'test',
}

export const isDevMail = () => !config.smtp.host
