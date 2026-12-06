import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { SCHEMA_SQL } from '../server/schema'

describe('migração do Supabase', () => {
  it('é igual ao esquema que o servidor aplica (rode npm run db:migration se falhar)', () => {
    const file = fs.readFileSync('supabase/migrations/20261206000000_app_cblp.sql', 'utf8')
    expect(file.split('\n').slice(1).join('\n')).toBe(SCHEMA_SQL.trimStart())
  })
  it('liga RLS em todas as tabelas expostas pela API do Supabase', () => {
    for (const t of ['records', 'files', 'auth_codes', 'rate_hits']) expect(SCHEMA_SQL).toContain(`alter table ${t} enable row level security`)
  })
})
