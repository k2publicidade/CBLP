import { describe, it, expect } from 'vitest'
import { cleanUrl } from '../server/storage'

describe('URL do banco', () => {
  it('remove parâmetros de SSL da integração Supabase/Vercel e mantém o resto', () => {
    expect(cleanUrl('postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x'))
      .toBe('postgres://u:p@aws-0-sa-east-1.pooler.supabase.com:6543/postgres')
    expect(cleanUrl('postgres://u:p@h:5432/db?sslmode=require&application_name=cblp')).toBe('postgres://u:p@h:5432/db?application_name=cblp')
    expect(cleanUrl('postgres://u:p@h:5432/db')).toBe('postgres://u:p@h:5432/db')
  })
})
