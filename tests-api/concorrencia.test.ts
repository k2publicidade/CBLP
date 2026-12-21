import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { spawn, type ChildProcess, execSync } from 'node:child_process'
import { seedPeople } from '../src/data/seedCadastro'

// Simula a Vercel: duas instâncias do servidor, sem memória compartilhada, no mesmo Postgres.
const DB_URL = process.env.TEST_DATABASE_URL ?? ''
const PORTS = [8811, 8812]
const procs: ChildProcess[] = []

async function up(port: number) {
  const p = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port), DATABASE_URL: DB_URL, DEMO_DATA: 'true', NODE_ENV: 'test', STATIC_DIR: 'nao-existe', UPLOAD_DIR: 'data/test-uploads' }, stdio: 'pipe' })
  p.stderr?.on('data', (d) => process.stderr.write(d))
  procs.push(p)
  for (let i = 0; i < 80; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return } catch { /* aguardando */ } await new Promise((r) => setTimeout(r, 250)) }
  throw new Error('instância não subiu')
}

async function login(port: number, email: string) {
  const base = `http://127.0.0.1:${port}`
  const c = await (await fetch(`${base}/api/auth/code`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })).json()
  const v = await fetch(`${base}/api/auth/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, code: c.devCode }) })
  return v.headers.get('set-cookie')!.split(';')[0]
}
const post = (port: number, cookie: string, body: unknown) => fetch(`http://127.0.0.1:${port}/api/action`, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body) })
const state = async (port: number, cookie: string) => (await (await fetch(`http://127.0.0.1:${port}/api/state`, { headers: { cookie } })).json()).db

describe.runIf(!!DB_URL)('várias instâncias no mesmo banco (como na Vercel)', () => {
  beforeAll(async () => {
    execSync(`psql "${DB_URL}" -c "drop table if exists records, files, auth_codes, rate_hits cascade; drop sequence if exists cblp_seq, cblp_ord"`, { stdio: 'ignore' })
    await Promise.all(PORTS.map(up)) // as duas sobem juntas: só uma pode criar e preencher o banco
  }, 60_000)
  afterAll(() => { procs.forEach((p) => p.kill()) })

  it('o banco é preenchido uma única vez mesmo com instâncias subindo juntas', () => {
    const n = execSync(`psql "${DB_URL}" -At -c "select count(*) from records where collection = 'people'"`).toString().trim()
    expect(Number(n)).toBe(seedPeople.length)
  })

  it('o que uma instância grava, a outra enxerga na hora', async () => {
    const anaA = await login(PORTS[0], 'anabeatriz.costa@email.com')
    const juB = await login(PORTS[1], 'juliana.prado@cblp.org.br')
    const r = await post(PORTS[0], anaA, { name: 'createDemand', args: { flow: 'atendimento', type: 't_duvida', subject: 'Pergunta feita na instância A', description: 'Teste entre instâncias.', priority: 'normal' } })
    expect(r.status).toBe(200)
    const id = (await r.json()).result
    expect((await state(PORTS[1], juB)).demands.some((d: { id: string }) => d.id === id)).toBe(true)
    // e a instância B decide sobre ela sem esperar
    expect((await post(PORTS[1], juB, { name: 'assignDemand', args: { id, sectorId: 's_sec', assigneeId: 'p_juliana' } })).status).toBe(200)
    expect((await state(PORTS[0], anaA)).demands.find((d: { id: string }) => d.id === id).status).toBe('atendimento')
    const order = async (p: number, k: string) => (await state(p, k)).demands.map((d: { id: string }) => d.id)
    expect(await order(PORTS[0], anaA)).toEqual(await order(PORTS[1], await login(PORTS[1], 'anabeatriz.costa@email.com')))
  })

  it('40 gravações simultâneas nas duas instâncias: nada se perde e os protocolos não se repetem', async () => {
    const cookies = [await login(PORTS[0], 'anabeatriz.costa@email.com'), await login(PORTS[1], 'lucas.alves@email.com')] // um código por e-mail por vez
    const res = await Promise.all(Array.from({ length: 40 }, (_, i) => post(PORTS[i % 2], cookies[i % 2], { name: 'createDemand', args: { flow: 'atendimento', type: 't_duvida', subject: `Carga simultânea ${i}`, description: 'Teste de concorrência.', priority: 'normal' } })))
    expect(res.every((r) => r.status === 200)).toBe(true)
    const ju = await login(PORTS[1], 'juliana.prado@cblp.org.br')
    const demands = (await state(PORTS[1], ju)).demands as { subject: string; protocol: string }[]
    const mine = demands.filter((d) => d.subject.startsWith('Carga simultânea'))
    expect(mine).toHaveLength(40)
    expect(new Set(mine.map((d) => d.protocol)).size).toBe(40)
    const rows = execSync(`psql "${DB_URL}" -At -c "select count(*) from records where collection = 'demands' and data->>'subject' like 'Carga simultânea%'"`).toString().trim()
    expect(Number(rows)).toBe(40)
  }, 60_000)

  it('registro reenviado por instâncias diferentes não duplica (mesmo clientId)', async () => {
    const a = await login(PORTS[0], 'anabeatriz.costa@email.com')
    const b = await login(PORTS[1], 'anabeatriz.costa@email.com')
    const reg = { name: 'registerExecution', args: { sessionId: 'ss3', athleteId: 'p_ana', sessionVersion: 1, status: 'realizado', results: [], videos: [], clientId: 'c-duplo-1' } }
    const [r1, r2] = await Promise.all([post(PORTS[0], a, reg), post(PORTS[1], b, reg)])
    expect((await r1.json()).result).toBe((await r2.json()).result)
    const n = execSync(`psql "${DB_URL}" -At -c "select count(*) from records where collection = 'executions' and data->>'clientId' = 'c-duplo-1'"`).toString().trim()
    expect(Number(n)).toBe(1)
  })
})
