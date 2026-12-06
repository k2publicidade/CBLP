// Grava o esquema do banco (server/schema.ts) como migração da CLI do Supabase.
import fs from 'node:fs'
import { SCHEMA_SQL } from '../server/schema.ts'
fs.mkdirSync('supabase/migrations', { recursive: true })
fs.writeFileSync('supabase/migrations/20261206000000_app_cblp.sql', `-- Gerado por scripts/gerar-migracao.mjs a partir de server/schema.ts. Não edite à mão.\n${SCHEMA_SQL.trimStart()}`)
console.log('supabase/migrations/20261206000000_app_cblp.sql')
