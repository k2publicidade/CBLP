import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawn, type ChildProcess, execSync } from 'node:child_process'
import fs from 'node:fs'
import { institutionArgs, signupArgs } from '../tests/fixtures'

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
  /** Envia um arquivo pelos três passos e devolve o id. */
  async upload(name = 'documento.pdf', content = '%PDF-1.4 teste') {
    const body = Buffer.from(content)
    const st = await this.req('/api/upload/start', { method: 'POST', body: JSON.stringify({ name, type: 'application/pdf', size: body.length }) })
    expect(st.status).toBe(200)
    expect((await this.req(st.body.upload.url, { method: 'PUT', body, headers: st.body.upload.headers })).status).toBe(200)
    const up = await this.req('/api/upload/finish', { method: 'POST', body: JSON.stringify({ fileId: st.body.fileId }) })
    expect(up.status).toBe(200)
    return up.body.fileId as string
  }
  action(name: string, args: unknown, extra: Record<string, unknown> = {}) { return this.req('/api/action', { method: 'POST', body: JSON.stringify({ name, args, ...extra }) }) }
}

beforeAll(async () => {
  if (DB_URL) execSync(`psql "${DB_URL}" -c "drop table if exists records, files, auth_codes, rate_hits cascade; drop sequence if exists cblp_seq, cblp_ord"`, { stdio: 'ignore' })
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
    const forbidden = await ana.action('assignDemand', { id, sectorId: 's_sec', assigneeId: 'p_ana' })
    expect(forbidden.status).toBe(403)
    const ju = new Client(); const sj = await ju.login('juliana.prado@cblp.org.br')
    expect(sj.db.demands.find((d: { id: string }) => d.id === id).status).toBe('aberta')
    expect((await ju.action('assignDemand', { id, sectorId: 's_sec', assigneeId: 'p_juliana' })).status).toBe(200)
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
    expect((await ana.action('upsertDocument', { docId: 'doc2', ownerKind: 'pessoa', ownerId: 'p_ana', type: 'Atestado médico ou declaração de saúde', fileName: 'atestado.pdf', size: up.body.size, fileId, validUntil: '2027-11-01' })).status).toBe(200)
    expect((await ana.req(`/api/files/${fileId}`)).status).toBe(200)
    const rafael = new Client(); await rafael.login('rafael.nogueira@cblp.org.br')
    expect((await rafael.req(`/api/files/${fileId}`)).status).toBe(200) // Secretaria confere
    const lucas = new Client(); await lucas.login('lucas.alves@email.com')
    expect((await lucas.req(`/api/files/${fileId}`)).status).toBe(403)
    const roberto = new Client(); await roberto.login('presidencia@flperj.org.br')
    expect((await roberto.req(`/api/files/${fileId}`)).status).toBe(403) // a federação vê só se foi conferido
    const doc = (await roberto.req('/api/state')).body.db.documents.find((d: { id: string }) => d.id === 'doc2')
    expect(doc).toMatchObject({ status: 'em_analise', redacted: true, versions: [] })
    // cada abertura fica registrada, com autor e IP
    const seen = (await ana.req('/api/state')).body.db.accessLog.filter((a: { docId: string; actorId: string }) => a.docId === 'doc2' && a.actorId === 'p_rafael')
    expect(seen[0]).toMatchObject({ action: 'visualizou', ownerId: 'p_ana' })
    expect(seen[0].ip).toBeTruthy()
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

  it('arquivo de outra pessoa não pode ser anexado ao próprio documento', async () => {
    const ana = new Client(); await ana.login('anabeatriz.costa@email.com')
    const id = await ana.upload()
    const lucas = new Client(); await lucas.login('lucas.alves@email.com')
    const args = { ownerKind: 'pessoa', ownerId: 'p_lucas', type: 'Outro documento', fileName: 'x.pdf', size: 1 }
    expect((await lucas.action('upsertDocument', { ...args, fileId: id })).status).toBe(400)
    expect((await lucas.action('upsertDocument', { ...args, fileId: 'f_naoexiste' })).status).toBe(400)
    expect((await lucas.action('upsertDocument', args)).status).toBe(400)
    expect((await lucas.action('addDemandEvent', { id: 'd1', kind: 'anexo', visibility: 'publica', attachment: { fileName: 'x.pdf', size: 1, docId: id } })).status).toBeGreaterThanOrEqual(400)
    expect((await lucas.req(`/api/files/${id}`)).status).toBe(403)
  })

  it('cadastro completo: e-mail confirmado, arquivos, vínculo, análise e aprovação', async () => {
    const email = 'novo.atleta@email.com'
    const args = signupArgs(4, { email, n: 700 })
    const novo = new Client()
    expect((await novo.action('signup', args)).status).toBe(403)
    expect((await novo.req('/api/upload/start', { method: 'POST', body: JSON.stringify({ name: 'a.pdf', type: 'application/pdf', size: 5 }) })).status).toBe(401)
    const v = await novo.login(email)
    expect(v.userId).toBeNull()
    // com o e-mail confirmado já dá para escolher o treinador, sem outros dados pessoais
    const carlos = v.db.people.find((p: { id: string }) => p.id === 'p_carlos')
    expect(carlos).toMatchObject({ name: 'Carlos Menezes', email: '', phone: '' })
    expect((await novo.action('signup', { ...args, person: { ...args.person, email: 'outro@email.com' } })).status).toBe(403)
    expect((await novo.action('signup', args)).status).toBe(400) // sem os arquivos
    for (const d of args.docs!) d.fileId = await novo.upload(d.fileName)
    const ok = await novo.action('signup', args)
    expect(ok.body.error).toBeUndefined()
    const id = ok.body.userId as string
    expect(ok.body.db.people.find((p: { id: string }) => p.id === id).status).toBe('pendente')
    const consents = ok.body.db.consents.filter((x: { personId: string }) => x.personId === id)
    expect(consents.map((x: { kind: string }) => x.kind).sort()).toEqual(['privacidade', 'uso'])
    expect(consents[0].ip).toBeTruthy()
    // a conta criada continua dona dos arquivos
    expect((await novo.req(`/api/files/${args.docs![0].fileId}`)).status).toBe(200)

    const secretaria = new Client(); await secretaria.login('rafael.nogueira@cblp.org.br')
    expect((await secretaria.action('openReview', { kind: 'pessoa', id })).status).toBe(400) // falta o clube confirmar
    const clube = new Client(); const sc = await clube.login('secretaria@forcacarioca.com.br')
    const vinc = sc.db.vinculos.find((x: { personId: string }) => x.personId === id)
    expect(sc.db.documents.filter((d: { ownerId: string }) => d.ownerId === id).every((d: { redacted?: boolean }) => d.redacted)).toBe(true)
    expect((await clube.action('setVinculoStatus', { id: vinc.id, to: 'ativo' })).status).toBe(200)
    expect((await clube.action('setReviewStatus', { kind: 'pessoa', id, to: 'ativo' })).status).toBe(403)

    expect((await secretaria.action('openReview', { kind: 'pessoa', id })).status).toBe(200)
    expect((await secretaria.action('setReviewStatus', { kind: 'pessoa', id, to: 'ativo' })).status).toBe(400) // nada conferido
    let st = (await secretaria.req('/api/state')).body.db
    for (const d of st.documents.filter((x: { ownerId: string; status: string }) => x.ownerId === id && x.status === 'em_analise')) expect((await secretaria.action('reviewDocument', { docId: d.id, to: 'aprovado' })).status).toBe(200)
    for (const key of ['identidade', 'categoria', 'perfil', 'responsavel']) await secretaria.action('checkItem', { kind: 'pessoa', id, key, ok: true })
    const done = await secretaria.action('setReviewStatus', { kind: 'pessoa', id, to: 'ativo' })
    expect(done.body.error).toBeUndefined()
    st = (await novo.req('/api/state')).body.db
    expect(st.people.find((p: { id: string }) => p.id === id).status).toBe('ativo')
    expect(st.grants.find((g: { personId: string }) => g.personId === id).status).toBe('ativo')
  })

  it('instituição com representante se cadastra e acompanha a própria situação', async () => {
    const email = 'rita@x.com'
    const args = institutionArgs(9, { email })
    const c = new Client(); await c.login(email)
    for (const d of args.docs!) d.fileId = await c.upload(d.fileName)
    const r = await c.action('signup', args)
    expect(r.body.error).toBeUndefined()
    const inst = r.body.db.institutions.find((i: { shortName: string }) => i.shortName === 'AT LPO')
    expect(inst).toMatchObject({ status: 'pendente', cnpj: args.institution!.cnpj })
    expect((await c.req(`/api/files/${args.docs![0].fileId}`)).status).toBe(200)
    const flp = new Client(); await flp.login('presidencia@flperj.org.br')
    expect((await flp.action('confirmInstitution', { id: inst.id })).status).toBe(200)
  })

  it('revogar o aviso de privacidade suspende o cadastro e encerra a sessão', async () => {
    const c = new Client(); const s = await c.login('novo.atleta@email.com')
    const x = s.db.consents.find((k: { kind: string }) => k.kind === 'privacidade')
    const r = await c.action('revokeConsent', { id: x.id, reason: 'Não quero mais participar' })
    expect(r.status).toBe(200)
    expect(r.body.userId).toBeNull()
    expect(r.body.db.people).toHaveLength(0)
    expect((await c.req('/api/state')).body.userId).toBeNull()
  })

  it('texto com emoji cortado e caractere nulo não derruba a gravação', async () => {
    const ana = new Client(); await ana.login('anabeatriz.costa@email.com')
    const r = await ana.action('createDemand', { flow: 'atendimento', type: 't_duvida', subject: 'Emoji cortado \ud83d aqui', description: 'Nulo \u0000 no meio do texto', priority: 'normal' })
    expect(r.status).toBe(200)
  })

  it('o código tem cinco tentativas mesmo com chamadas simultâneas, e vale uma vez', async () => {
    const c = new Client(); const email = 'lucas.alves@email.com'
    const code = (await c.req('/api/auth/code', { method: 'POST', body: JSON.stringify({ email }) })).body.devCode
    const wrong = code === '000000' ? '111111' : '000000'
    const send = (k: string) => new Client().req('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email, code: k }) })
    const res = await Promise.all(Array.from({ length: 12 }, () => send(wrong)))
    expect(res.filter((r) => r.status === 400).length).toBeLessThanOrEqual(4)
    expect((await send(code)).status).toBe(429)
    const again = (await c.req('/api/auth/code', { method: 'POST', body: JSON.stringify({ email }) })).body.devCode
    const two = await Promise.all([send(again), send(again)])
    expect(two.filter((r) => r.status === 200)).toHaveLength(1)
  })

  it('dados continuam após reiniciar o servidor', async () => {
    await stop(); await start()
    const ju = new Client(); const s = await ju.login('juliana.prado@cblp.org.br')
    expect(s.db.demands.some((d: { subject: string }) => d.subject === 'Dúvida sobre a carteirinha')).toBe(true)
    expect(s.db.people.some((p: { email: string }) => p.email === 'novo.atleta@email.com')).toBe(true)
  }, 60_000)

  it.runIf(!!DB_URL)('o banco recusa alterar ou apagar auditoria, acessos e aceites', () => {
    const sql = (q: string) => execSync(`psql "${DB_URL}" -v ON_ERROR_STOP=1`, { input: q, stdio: 'pipe' })
    for (const col of ['audit', 'accessLog', 'consents']) {
      expect(() => sql(`delete from records where collection = '${col}'`)).toThrow()
      expect(() => sql(`update records set data = '{}' where collection = '${col}'`)).toThrow()
      expect(() => sql(`update records set deleted = true where collection = '${col}'`)).toThrow()
    }
    // a revogação é anotada uma vez, sem mexer no resto
    expect(() => sql(`update records set data = data || '{"version":"9.9","revokedAt":"x"}' where collection = 'consents' and not data ? 'revokedAt'`)).toThrow()
    expect(() => sql(`update records set data = data || '{"revokedAt":"y"}' where collection = 'consents' and data ? 'revokedAt'`)).toThrow()
  })
})
