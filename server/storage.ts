// Persistência: Postgres em produção/homologação; arquivo JSON só para desenvolvimento local.
// O banco inteiro fica em memória no processo (uma instância) e cada alteração é gravada na hora,
// apenas nos registros que mudaram, dentro de uma transação.
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { COLLECTIONS, type Db, emptyDb } from '../src/data/db'
import { config } from './config'

export interface Storage {
  load(): Promise<Db | null>
  save(db: Db, changed: (keyof Db)[]): Promise<void>
  saveFileMeta(meta: FileMeta): Promise<void>
  getFileMeta(id: string): Promise<FileMeta | null>
  health(): Promise<boolean>
  kind: string
}

export interface FileMeta { id: string; ownerId: string; name: string; mime: string; size: number; createdAt: string }

type Row = { id: string }

export class PgStorage implements Storage {
  kind = 'postgres'
  private pool: pg.Pool
  private cache = new Map<string, Map<string, string>>()
  constructor(url: string) {
    this.pool = new pg.Pool({ connectionString: url, max: 5, ssl: /sslmode=require|render\.com|neon\.tech|supabase/.test(url) ? { rejectUnauthorized: false } : undefined })
  }
  async migrate() {
    await this.pool.query(`
      create table if not exists records (
        collection text not null,
        id text not null,
        data jsonb not null,
        updated_at timestamptz not null default now(),
        primary key (collection, id)
      );
      create index if not exists records_collection on records (collection);
      create table if not exists files (
        id text primary key, owner_id text not null, name text not null, mime text not null,
        size integer not null, created_at timestamptz not null default now()
      );
      -- A auditoria é só de inclusão: o banco recusa alteração e exclusão desses registros.
      create or replace function records_audit_guard() returns trigger language plpgsql as $$
      begin
        if (old.collection = 'audit') then raise exception 'registros de auditoria não podem ser alterados'; end if;
        return case when tg_op = 'DELETE' then old else new end;
      end $$;
      drop trigger if exists records_audit_guard on records;
      create trigger records_audit_guard before update or delete on records for each row execute function records_audit_guard();
    `)
  }
  async load() {
    await this.migrate()
    const { rows } = await this.pool.query<{ collection: string; id: string; data: Row }>('select collection, id, data from records')
    if (!rows.length) return null
    const db = emptyDb() as unknown as Record<string, Row[]>
    for (const r of rows) {
      if (!db[r.collection]) continue
      db[r.collection].push(r.data)
      if (!this.cache.has(r.collection)) this.cache.set(r.collection, new Map())
      this.cache.get(r.collection)!.set(r.id, JSON.stringify(r.data))
    }
    // Ordem: mais recentes primeiro onde o app espera isso
    for (const k of ['audit', 'notifications', 'demands', 'announcements', 'imports', 'executions'] as const) {
      (db[k] as unknown as { at?: string; createdAt?: string }[]).sort((a, b) => String(b.at ?? b.createdAt ?? '').localeCompare(String(a.at ?? a.createdAt ?? '')))
    }
    return db as unknown as Db
  }
  async save(db: Db, changed: (keyof Db)[]) {
    const client = await this.pool.connect()
    try {
      await client.query('begin')
      for (const col of changed) {
        const rows = db[col] as unknown as Row[]
        const prev = this.cache.get(col) ?? new Map<string, string>()
        const next = new Map<string, string>()
        for (const r of rows) {
          const s = JSON.stringify(r)
          next.set(r.id, s)
          if (prev.get(r.id) !== s) {
            if (col === 'audit' && prev.has(r.id)) continue
            await client.query('insert into records (collection, id, data, updated_at) values ($1, $2, $3, now()) on conflict (collection, id) do update set data = excluded.data, updated_at = now()', [col, r.id, s])
          }
        }
        const gone = [...prev.keys()].filter((id) => !next.has(id))
        if (gone.length && col !== 'audit') await client.query('delete from records where collection = $1 and id = any($2)', [col, gone])
        this.cache.set(col, next)
      }
      await client.query('commit')
    } catch (e) {
      await client.query('rollback'); throw e
    } finally { client.release() }
  }
  async saveFileMeta(m: FileMeta) { await this.pool.query('insert into files (id, owner_id, name, mime, size, created_at) values ($1,$2,$3,$4,$5,$6)', [m.id, m.ownerId, m.name, m.mime, m.size, m.createdAt]) }
  async getFileMeta(id: string) {
    const { rows } = await this.pool.query('select id, owner_id as "ownerId", name, mime, size, created_at as "createdAt" from files where id = $1', [id])
    return (rows[0] as FileMeta) ?? null
  }
  async health() { try { await this.pool.query('select 1'); return true } catch { return false } }
}

export class FileStorage implements Storage {
  kind = 'arquivo'
  private meta: Record<string, FileMeta> = {}
  constructor(private file: string) {}
  private metaFile() { return this.file.replace(/\.json$/, '') + '.files.json' }
  async load() {
    try { this.meta = JSON.parse(fs.readFileSync(this.metaFile(), 'utf8')) } catch { /* vazio */ }
    if (!fs.existsSync(this.file)) return null
    const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'))
    const db = emptyDb() as unknown as Record<string, unknown[]>
    for (const k of COLLECTIONS) db[k] = raw[k] ?? []
    return db as unknown as Db
  }
  async save(db: Db) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    const tmp = this.file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(db))
    fs.renameSync(tmp, this.file)
  }
  async saveFileMeta(m: FileMeta) { this.meta[m.id] = m; fs.mkdirSync(path.dirname(this.file), { recursive: true }); fs.writeFileSync(this.metaFile(), JSON.stringify(this.meta)) }
  async getFileMeta(id: string) { return this.meta[id] ?? null }
  async health() { return true }
}

export function createStorage(): Storage {
  if (config.databaseUrl) return new PgStorage(config.databaseUrl)
  if (config.prod) throw new Error('DATABASE_URL é obrigatória em produção.')
  return new FileStorage(config.dataFile)
}
