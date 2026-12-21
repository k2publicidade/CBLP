// Persistência do App CBLP.
// - Postgres (Supabase em produção): pensado para funções serverless (Vercel), com várias instâncias ao mesmo tempo.
//   Cada instância guarda uma cópia em memória e, a cada requisição, busca só os registros alterados desde a
//   última leitura (coluna seq). Gravações acontecem dentro de uma transação com trava (pg_advisory_xact_lock),
//   então duas instâncias nunca gravam ao mesmo tempo e nenhuma decide com dados velhos.
// - Arquivo JSON: só para desenvolvimento local e testes.
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { COLLECTIONS, type Db, emptyDb } from '../src/data/db'
import { SCHEMA_SQL } from './schema'

export interface FileMeta { id: string; ownerId: string; name: string; mime: string; size: number; status: 'pendente' | 'ok'; createdAt: string }
export interface CodeRec { hash: string; expiresAt: number; tries: number; sentAt: number }
export type WriteFn<T> = (db: Db) => { db: Db; changed: (keyof Db)[]; result: T }

export interface Storage {
  kind: 'postgres' | 'arquivo'
  init(seed: () => Db): Promise<void>
  read(): Promise<Db>
  write<T>(fn: WriteFn<T>): Promise<T>
  codeGet(email: string): Promise<CodeRec | null>
  codeSet(email: string, rec: CodeRec): Promise<void>
  /** Conta uma tentativa e devolve o código, ou null se não há código ou se as tentativas acabaram. */
  codeTake(email: string, max: number): Promise<CodeRec | null>
  /** Apaga o código conferido. Devolve false se outra chamada já o usou. */
  codeDelete(email: string, hash: string): Promise<boolean>
  /** Conta uma tentativa na janela (em segundos) e devolve o total da janela. */
  hit(key: string, windowSec: number): Promise<number>
  fileCreate(meta: FileMeta): Promise<void>
  fileGet(id: string): Promise<FileMeta | null>
  fileMarkOk(id: string, size: number): Promise<void>
  /** Passa os arquivos enviados durante o cadastro para a conta criada. */
  fileReassign(from: string, to: string): Promise<void>
  health(): Promise<boolean>
  close(): Promise<void>
}

/** Coleções exibidas da mais recente para a mais antiga. */
const NEWEST_FIRST = new Set<keyof Db>(['audit', 'notifications', 'demands', 'announcements', 'imports', 'executions', 'consents', 'accessLog', 'attendances'])
/** Só inclusão: o que já está gravado nunca é reescrito nem apagado. */
const APPEND_ONLY = new Set<string>(['audit', 'accessLog'])
const LOCK_KEY = 724_001
type Row = { id: string }
const stamp = (r: Record<string, unknown>) => String(r.createdAt ?? r.at ?? r.enrolledAt ?? '')
const newestFirst = (a: Row, b: Row) => { const x = stamp(a as never), y = stamp(b as never); return x === y ? (a.id < b.id ? 1 : -1) : x < y ? 1 : -1 }

/** O Postgres recusa o caractere nulo e metades de emoji cortado: saem do texto antes de gravar. */
export function toJson(v: unknown): string {
  const s = JSON.stringify(v)
  if (!/\\u(0000|d[89a-f])/i.test(s)) return s
  return JSON.stringify(v, (_, x) => (typeof x === 'string' ? x.replace(/\u0000|\p{Surrogate}/gu, '') : x))
}

/** Fila simples: evita que duas operações da mesma instância mexam na cópia em memória ao mesmo tempo. */
function mutex() {
  let last: Promise<unknown> = Promise.resolve()
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const run = last.then(fn, fn)
    last = run.catch(() => undefined)
    return run
  }
}

// ======================= Postgres =======================

/** Tira da URL os parâmetros de SSL (ex.: ?sslmode=require da integração Supabase/Vercel): o pg os trata como
 *  verificação completa e recusaria a cadeia de certificados do pooler. O SSL é configurado abaixo. */
export function cleanUrl(url: string): string {
  const q = url.indexOf('?')
  if (q < 0) return url
  const params = new URLSearchParams(url.slice(q + 1))
  for (const k of [...params.keys()]) if (/^(ssl|uselibpqcompat$|supa$)/.test(k)) params.delete(k)
  const rest = params.toString()
  return url.slice(0, q) + (rest ? `?${rest}` : '')
}

export class PgStorage implements Storage {
  kind = 'postgres' as const
  private pool: pg.Pool
  private db: Db | null = null
  private seq = 0
  private rows = new Map<string, string>()
  private lock = mutex()

  constructor(url: string) {
    const remote = !/@(localhost|127\.0\.0\.1)(:|\/)/.test(url)
    this.pool = new pg.Pool({
      connectionString: cleanUrl(url),
      // Em serverless cada instância usa poucas conexões; o pooler do Supabase (porta 6543) multiplexa.
      max: Number(process.env.PG_POOL_MAX ?? 3),
      idleTimeoutMillis: 10_000,
      ssl: remote ? { rejectUnauthorized: false } : undefined,
    })
    // Conexão parada que o banco encerrou: sem este tratamento o processo inteiro cairia.
    this.pool.on('error', (e) => console.error('[cblp] conexão com o banco encerrada', e.message))
  }

  async init(seed: () => Db) {
    const c = await this.pool.connect()
    try {
      // Tudo dentro da trava: instâncias que sobem juntas não criam as tabelas ao mesmo tempo.
      await c.query('begin')
      await c.query('select pg_advisory_xact_lock($1)', [LOCK_KEY])
      const { rows } = await c.query<{ ok: string | null }>("select to_regclass('public.records') as ok")
      if (!rows[0].ok) await c.query(SCHEMA_SQL)
      const n = await c.query<{ n: string }>('select count(*)::text as n from records')
      if (n.rows[0].n === '0') {
        const db = seed()
        for (const col of COLLECTIONS) {
          const list = db[col] as unknown as Row[]
          if (list.length) await this.upsert(c, col, list.map((r) => ({ id: r.id, json: toJson(r) })))
        }
        console.log('[cblp] banco novo preenchido')
      }
      await c.query('commit')
    } catch (e) {
      await c.query('rollback').catch(() => {})
      throw e
    } finally { c.release() }
  }

  private key(col: string, id: string) { return `${col}\u0000${id}` }

  private applyRows(list: { collection: string; id: string; data: Row; deleted: boolean; seq: string }[]) {
    if (!this.db) return
    const db = { ...this.db } as unknown as Record<string, Row[]>
    const touched = new Set<string>()
    for (const r of list) {
      if (!(r.collection in db)) continue
      if (!touched.has(r.collection)) { db[r.collection] = [...db[r.collection]]; touched.add(r.collection) }
      const arr = db[r.collection]
      const i = arr.findIndex((x) => x.id === r.id)
      const k = this.key(r.collection, r.id)
      if (r.deleted) {
        if (i >= 0) arr.splice(i, 1)
        this.rows.delete(k)
      } else {
        if (i >= 0) arr[i] = r.data
        else if (NEWEST_FIRST.has(r.collection as keyof Db)) arr.unshift(r.data)
        else arr.push(r.data)
        this.rows.set(k, JSON.stringify(r.data))
      }
      this.seq = Math.max(this.seq, Number(r.seq))
    }
    for (const k of touched) if (NEWEST_FIRST.has(k as keyof Db)) db[k].sort(newestFirst)
    this.db = db as unknown as Db
  }

  private async sync(c: pg.PoolClient | pg.Pool) {
    if (!this.db) {
      const { rows } = await c.query<{ collection: string; id: string; data: Row; deleted: boolean; seq: string }>('select collection, id, data, deleted, seq::text from records order by ord')
      const db = emptyDb() as unknown as Record<string, Row[]>
      this.rows.clear(); this.seq = 0
      for (const r of rows) {
        this.seq = Math.max(this.seq, Number(r.seq))
        if (r.deleted || !db[r.collection]) continue
        db[r.collection].push(r.data)
        this.rows.set(this.key(r.collection, r.id), JSON.stringify(r.data))
      }
      for (const k of NEWEST_FIRST) (db[k] as unknown as Row[]).sort(newestFirst)
      this.db = db as unknown as Db
      return
    }
    const { rows } = await c.query<{ collection: string; id: string; data: Row; deleted: boolean; seq: string }>('select collection, id, data, deleted, seq::text from records where seq > $1 order by seq', [this.seq])
    if (rows.length) this.applyRows(rows)
  }

  read() {
    return this.lock(async () => { await this.sync(this.pool); return this.db! })
  }

  private async upsert(c: pg.PoolClient, col: string, items: { id: string; json: string }[]) {
    const out: number[] = []
    for (let i = 0; i < items.length; i += 500) {
      const part = items.slice(i, i + 500)
      const { rows } = await c.query<{ seq: string }>(
        `insert into records (collection, id, data)
         select $1, x.id, x.data::jsonb from unnest($2::text[], $3::text[]) with ordinality as x(id, data, n) order by x.n
         on conflict (collection, id) do update set data = excluded.data, deleted = false, seq = nextval('cblp_seq'), updated_at = now()
         returning seq::text`,
        [col, part.map((p) => p.id), part.map((p) => p.json)],
      )
      out.push(...rows.map((r) => Number(r.seq)))
    }
    return out
  }

  write<T>(fn: WriteFn<T>): Promise<T> {
    return this.lock(async () => {
      const c = await this.pool.connect()
      try {
        await c.query('begin')
        await c.query('select pg_advisory_xact_lock($1)', [LOCK_KEY])
        await this.sync(c) // dentro da trava: decide sempre com o estado mais recente
        const out = fn(this.db!)
        const newRows = new Map<string, string>()
        const goneKeys: string[] = []
        let maxSeq = this.seq
        for (const col of out.changed) {
          const list = out.db[col] as unknown as Row[]
          const changed: { id: string; json: string }[] = []
          const keep = new Set<string>()
          for (const r of list) {
            const k = this.key(col, r.id); keep.add(k)
            const json = toJson(r)
            if (this.rows.get(k) === json) continue
            if (APPEND_ONLY.has(col) && this.rows.has(k)) continue
            changed.push({ id: r.id, json }); newRows.set(k, json)
          }
          if (changed.length) maxSeq = Math.max(maxSeq, ...(await this.upsert(c, col, changed)))
          if (!APPEND_ONLY.has(col) && col !== 'consents') {
            const gone = [...this.rows.keys()].filter((k) => k.startsWith(`${col}\u0000`) && !keep.has(k)).map((k) => k.split('\u0000')[1])
            if (gone.length) {
              const { rows } = await c.query<{ seq: string }>("update records set deleted = true, seq = nextval('cblp_seq'), updated_at = now() where collection = $1 and id = any($2) returning seq::text", [col, gone])
              maxSeq = Math.max(maxSeq, ...rows.map((r) => Number(r.seq)))
              gone.forEach((id) => goneKeys.push(this.key(col, id)))
            }
          }
        }
        await c.query('commit')
        newRows.forEach((v, k) => this.rows.set(k, v))
        goneKeys.forEach((k) => this.rows.delete(k))
        this.db = out.db
        this.seq = maxSeq
        return out.result
      } catch (e) {
        await c.query('rollback').catch(() => {})
        throw e
      } finally { c.release() }
    })
  }

  async codeGet(email: string) {
    const { rows } = await this.pool.query<{ hash: string; e: string; tries: number; s: string }>('select hash, extract(epoch from expires_at)*1000 as e, tries, extract(epoch from sent_at)*1000 as s from auth_codes where email = $1', [email])
    return rows[0] ? { hash: rows[0].hash, expiresAt: Number(rows[0].e), tries: rows[0].tries, sentAt: Number(rows[0].s) } : null
  }
  async codeSet(email: string, r: CodeRec) {
    await this.pool.query('insert into auth_codes (email, hash, expires_at, tries, sent_at) values ($1, $2, to_timestamp($3 / 1000.0), $4, to_timestamp($5 / 1000.0)) on conflict (email) do update set hash = excluded.hash, expires_at = excluded.expires_at, tries = excluded.tries, sent_at = excluded.sent_at', [email, r.hash, r.expiresAt, r.tries, r.sentAt])
  }
  async codeTake(email: string, max: number) {
    const { rowCount } = await this.pool.query('update auth_codes set tries = tries + 1 where email = $1 and tries < $2', [email, max])
    return rowCount ? this.codeGet(email) : null
  }
  async codeDelete(email: string, hash: string) { return !!(await this.pool.query('delete from auth_codes where email = $1 and hash = $2', [email, hash])).rowCount }
  async hit(key: string, windowSec: number) {
    const { rows } = await this.pool.query<{ hits: number }>(
      `insert into rate_hits (key, hits, window_start) values ($1, 1, now())
       on conflict (key) do update set
         hits = case when rate_hits.window_start < now() - make_interval(secs => $2) then 1 else rate_hits.hits + 1 end,
         window_start = case when rate_hits.window_start < now() - make_interval(secs => $2) then now() else rate_hits.window_start end
       returning hits`, [key, windowSec])
    return rows[0].hits
  }
  async fileCreate(m: FileMeta) {
    await this.pool.query('insert into files (id, owner_id, name, mime, size, status, created_at) values ($1, $2, $3, $4, $5, $6, $7)', [m.id, m.ownerId, m.name, m.mime, m.size, m.status, m.createdAt])
  }
  async fileGet(id: string) {
    const { rows } = await this.pool.query('select id, owner_id as "ownerId", name, mime, size::int as size, status, created_at as "createdAt" from files where id = $1', [id])
    return (rows[0] as FileMeta) ?? null
  }
  async fileMarkOk(id: string, size: number) { await this.pool.query("update files set status = 'ok', size = $2 where id = $1", [id, size]) }
  async fileReassign(from: string, to: string) { await this.pool.query('update files set owner_id = $2 where owner_id = $1', [from, to]) }
  async health() { try { await this.pool.query('select 1'); return true } catch { return false } }
  async close() { await this.pool.end() }
}

// ======================= Arquivo (desenvolvimento) =======================

export class FileStorage implements Storage {
  kind = 'arquivo' as const
  private db: Db | null = null
  private extra: { files: Record<string, FileMeta>; codes: Record<string, CodeRec> } = { files: {}, codes: {} }
  private hits = new Map<string, { n: number; t: number }>()
  private lock = mutex()
  constructor(private file: string) {}
  private extraFile() { return this.file.replace(/\.json$/, '') + '.extra.json' }
  private persist() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.db)); fs.renameSync(this.file + '.tmp', this.file)
    fs.writeFileSync(this.extraFile(), JSON.stringify(this.extra))
  }
  async init(seed: () => Db) {
    try { this.extra = JSON.parse(fs.readFileSync(this.extraFile(), 'utf8')) } catch { /* vazio */ }
    if (fs.existsSync(this.file)) {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      const db = emptyDb() as unknown as Record<string, unknown[]>
      for (const k of COLLECTIONS) db[k] = raw[k] ?? []
      this.db = db as unknown as Db
    } else { this.db = seed(); this.persist() }
  }
  async read() { return this.db! }
  write<T>(fn: WriteFn<T>) { return this.lock(async () => { const out = fn(this.db!); this.db = out.db; this.persist(); return out.result }) }
  async codeGet(email: string) { return this.extra.codes[email] ?? null }
  async codeSet(email: string, r: CodeRec) { this.extra.codes[email] = r; this.persist() }
  async codeTake(email: string, max: number) { const r = this.extra.codes[email]; if (!r || r.tries >= max) return null; r.tries++; this.persist(); return { ...r } }
  async codeDelete(email: string, hash: string) { if (this.extra.codes[email]?.hash !== hash) return false; delete this.extra.codes[email]; this.persist(); return true }
  async hit(key: string, windowSec: number) {
    const now = Date.now(); const r = this.hits.get(key)
    if (!r || now - r.t > windowSec * 1000) { this.hits.set(key, { n: 1, t: now }); return 1 }
    return ++r.n
  }
  async fileCreate(m: FileMeta) { this.extra.files[m.id] = m; this.persist() }
  async fileGet(id: string) { return this.extra.files[id] ?? null }
  async fileMarkOk(id: string, size: number) { const m = this.extra.files[id]; if (m) { m.status = 'ok'; m.size = size; this.persist() } }
  async fileReassign(from: string, to: string) { Object.values(this.extra.files).forEach((m) => { if (m.ownerId === from) m.ownerId = to }); this.persist() }
  async health() { return true }
  async close() {}
}

export function createStorage(cfg: { databaseUrl: string; dataFile: string; prod: boolean }): Storage {
  if (cfg.databaseUrl) return new PgStorage(cfg.databaseUrl)
  if (cfg.prod) throw new Error('DATABASE_URL é obrigatória em produção.')
  return new FileStorage(cfg.dataFile)
}
