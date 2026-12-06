import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawn, type ChildProcess, execSync } from 'node:child_process'
import fs from 'node:fs'

// Sobe o servidor real (Postgres se DATABASE_URL existir; senão arquivo) com os dados de demonstração.
const PORT = 8799
const BASE = `http://127.0.0.1:${PORT}`
const DB_URL = process.env.TEST_DATABASE_URL ?? ''
const DATA = 'data/test-api.json'
let srv: ChildProcess

async function start() {
  srv = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(PORT), DATABASE_URL: DB_URL, DATA_FILE: DATA, UPLOAD_DIR: 'data/test-uploads', DEMO_DATA: 'true', NODE_ENV: 'test', STATIC_DIR: 'nao-existe' }, stdio: 'pipe' })
  srv.stderr?.on('data', (d) => process.stderr.write(d))
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) return } catch { /* aguardando */ } await new Promise((r) => setTimeout(r, 250)) }
  throw new Error('servidor não subiu')
}
const stop = () => new Promise<void>((r) => { srv.once('exit', () => r()); srv.kill() })

class Client {
  cookie = ''
  async req(path: string, init: RequestInit = {}) {
    const res = await fetch(BASE + path, { ...init, headers: { ...(init.body instanceof FormData || Buffer.isBuffer(init.body) ? {} : { 'Content-Type': 'application/json' }), ...(this.cookie ? { cookie: this.cookie } : {}), ...(init.headers ?? {}) } })
    const set = res.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0]
    return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text() }
  }
  async login(email: string) {
    const c = await this.req('/api/auth/code', { method: 'POST', body: JSON.stringify({ email }) })
    expect(c.status).toBe(200)
    const v = await this.req('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email, code: c.body.devCode }) })
    expect(v.status).toBe(200)
    return v.body
  }
  action(name: string, args: unknown, extra: Record<string, unknown> = {}) { return this.req('/api/action', { method: 'POST', body: JSON.stringify({ name, args, ...extra }) }) }
}

beforeAll(async () => {
  if (DB_URL) execSync(`psql "${DB_URL}" -c "drop table if exists records, files, auth_codes, rate_hits cascade; drop sequence if exists cblp_seq"`, { stdio: 'ignore' })
  else { fs.rmSync(DATA, { force: true }); fs.rmSync(DATA.replace(/\.json$/, '.extra.json'), { force: true }) }
  await start()
}, 60_000)
afterAll(async () => { await stop() })

describe('API do App CBLP', () => {
  it('sem sessão não há dados pessoais', async () => {
    const r = await new Client().req('/api/state')
    expect(r.body.userId).toBeNull()
    expect(r.body.db.people).toHaveLength(0)
    expect((await new Client().action('createDemand', {})).status).toBe(401)
    // lista de contas de demonstração só existe em homologação com SHOW_CODES=true
    expect((await new Client().req('/api/demo')).body.accounts).toEqual([])
  })

  it('login por código: código errado é recusado e o certo abre a sessão', async () => {
    const c = new Client()
    const code = await c.req('/api/auth/code', { method: 'POST', body: JSON.stringify({ email: 'anabeatriz.costa@email.com' }) })
    const wrong = code.body.devCode === '000000' ? '111111' : '000000'
    expect((await c.req('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email: 'anabeatriz.costa@email.com', code: wrong }) })).status).toBe(400)
    const ok = await c.req('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email: 'anabeatriz.costa@email.com', code: code.body.devCode }) })
    expect(ok.body.userId).toBe('p_ana')
  })

  it('o servidor filtra: atleta não recebe nota interna nem gabarito', async () => {
    const ana = new Client(); const s = await ana.login('anabeatriz.costa@email.com')
    expect(s.db.demands.find((d: { id: string }) => d.id === 'd1').events.some((e: { visibility: string }) => e.visibility === 'interna')).toBe(false)
    expect(s.db.courses[0].quiz.questions.every((q: { correct: number }) => q.correct === -1)).toBe(true)
  })

  it('ação permitida grava; ação proibida retorna 403 e não altera nada', async () => {
    const ana = new Client(); await ana.login('anabeatriz.costa@email.com')
    const r = await ana.action('createDemand', { flow: 'atendimento', type: 't_duvida', subject: 'Dúvida sobre a carteirinha', description: 'Como renovo?', priority: 'normal' })
    expect(r.status).toBe(200)
    const id = r.body.result as string
    expect(r.body.db.demands.some((d: { id: string }) => d.id === id)).toBe(true)
    const forbidden = await ana.action('assignDemand', { id, sectorId: 's_atend', assigneeId: 'p_ana' })
    expect(forbidden.status).toBe(403)
    const ju = new Client(); const sj = await ju.login('juliana.prado@cblp.org.br')
    expect(sj.db.demands.find((d: { id: string }) => d.id === id).status).toBe('aberta')
    expect((await ju.action('assignDemand', { id, sectorId: 's_atend', assigneeId: 'p_juliana' })).status).toBe(200)
  })

  it('representante só atua em nome da instituição que representa', async () => {
    const ana = new Client(); await ana.login('anabeatriz.costa@email.com')
    const r = await ana.action('createDemand', { flow: 'atendimento', type: 't_filia', subject: 'Filiação do clube', description: 'Em nome do clube', priority: 'normal' }, { actingInstitutionId: 'i_forca' })
    expect(r.status).toBe(200)
    expect(r.body.db.demands.find((d: { id: string }) => d.id === r.body.result).actingInstitutionId).toBeUndefined()
  })

  it('nota do curso calculada no servidor', async () => {
    const ana = new Client(); await ana.login('anabeatriz.costa@email.com')
    const r = await ana.action('submitQuiz', { enrollmentId: 'en1', answers: [1, 1, 1, 1, 0] })
    expect(r.body.result.score).toBe(100)
    expect(r.body.result.correct).toEqual([1, 1, 1, 1, 0])
  })

  it('arquivo enviado só pode ser baixado por quem vê o documento', async () => {
    const ana = new Client(); await ana.login('anabeatriz.costa@email.com')
    const pdf = Buffer.from('%PDF-1.4 teste de atestado')
    const st = await ana.req('/api/upload/start', { method: 'POST', body: JSON.stringify({ name: 'atestado.pdf', type: 'application/pdf', size: pdf.length }) })
    expect(st.status).toBe(200)
    const put = await ana.req(st.body.upload.url, { method: 'PUT', body: pdf, headers: st.body.upload.headers })
    expect(put.status).toBe(200)
    const up = await ana.req('/api/upload/finish', { method: 'POST', body: JSON.stringify({ fileId: st.body.fileId }) })
    expect(up.status).toBe(200)
    const fileId = up.body.fileId
    expect((await ana.action('upsertDocument', { docId: 'doc2', ownerKind: 'pessoa', ownerId: 'p_ana', type: 'Atestado médico de aptidão', fileName: 'atestado.pdf', size: up.body.size, fileId, validUntil: '2027-11-01' })).status).toBe(200)
    expect((await ana.req(`/api/files/${fileId}`)).status).toBe(200)
    const rafael = new Client(); await rafael.login('rafael.nogueira@cblp.org.br')
    expect((await rafael.req(`/api/files/${fileId}`)).status).toBe(200) // Registro analisa
    const lucas = new Client(); await lucas.login('lucas.alves@email.com')
    expect((await lucas.req(`/api/files/${fileId}`)).status).toBe(403)
    const roberto = new Client(); await roberto.login('presidencia@flperj.org.br')
    expect((await roberto.req(`/api/files/${fileId}`)).status).toBe(403) // dado de saúde
    expect((await ana.req('/api/upload/start', { method: 'POST', body: JSON.stringify({ name: 'virus.exe', type: 'application/x-msdownload', size: 10 }) })).status).toBe(400)
    expect((await ana.req('/api/upload/start', { method: 'POST', body: JSON.stringify({ name: 'grande.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 }) })).status).toBe(400)
    // outra pessoa não consegue enviar no lugar de quem iniciou, nem concluir um envio que não chegou
    const st2 = await ana.req('/api/upload/start', { method: 'POST', body: JSON.stringify({ name: 'x.pdf', type: 'application/pdf', size: 10 }) })
    expect((await lucas.req(st2.body.upload.url, { method: 'PUT', body: Buffer.from('0123456789'), headers: st2.body.upload.headers })).status).toBe(403)
    expect((await ana.req('/api/upload/finish', { method: 'POST', body: JSON.stringify({ fileId: st2.body.fileId }) })).status).toBe(400)
  })

  it('conferência pública mostra só o mínimo', async () => {
    const r = await new Client().req('/api/verificar/CBLP-024318-4AT')
    expect(r.body.ok).toBe(true)
    expect(JSON.stringify(r.body)).not.toContain('anabeatriz')
    expect(r.body.rows[0][1]).toBe('Ana B. C.')
    expect((await new Client().req('/api/verificar/CBLP-CERT-7Q2K-91XA')).body.kind).toBe('Certificado')
  })

  it('cadastro exige e-mail confirmado por código', async () => {
    const novo = new Client()
    const args = { name: 'Atleta Novo Teste', birth: '2000-02-02', email: 'novo.atleta@email.com', phone: '21999990000', city: 'Niterói', uf: 'RJ', profile: 4, institutionId: 'i_forca' }
    expect((await novo.action('signup', args)).status).toBe(403)
    const v = await novo.login('novo.atleta@email.com')
    expect(v.userId).toBeNull()
    expect((await novo.action('signup', { ...args, email: 'outro@email.com' })).status).toBe(403)
    const ok = await novo.action('signup', args)
    expect(ok.status).toBe(200)
    expect(ok.body.userId).toBeTruthy()
    expect(ok.body.db.people.find((p: { id: string }) => p.id === ok.body.userId).status).toBe('pendente')
  })

  it('dados continuam após reiniciar o servidor', async () => {
    await stop(); await start()
    const ju = new Client(); const s = await ju.login('juliana.prado@cblp.org.br')
    expect(s.db.demands.some((d: { subject: string }) => d.subject === 'Dúvida sobre a carteirinha')).toBe(true)
    expect(s.db.people.some((p: { email: string }) => p.email === 'novo.atleta@email.com')).toBe(true)
  }, 60_000)

  it.runIf(!!DB_URL)('o banco recusa alterar ou apagar registros de auditoria', () => {
    expect(() => execSync(`psql "${DB_URL}" -v ON_ERROR_STOP=1 -c "delete from records where collection = 'audit'"`, { stdio: 'pipe' })).toThrow()
    expect(() => execSync(`psql "${DB_URL}" -v ON_ERROR_STOP=1 -c "update records set data = '{}' where collection = 'audit'"`, { stdio: 'pipe' })).toThrow()
  })
})
