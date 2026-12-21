// Validações de formato usadas pela tela e repetidas no servidor.
export const digits = (s?: string) => String(s ?? '').replace(/\D/g, '')

const dv = (nums: number[], weights: number[]) => { const r = nums.reduce((a, n, i) => a + n * weights[i], 0) % 11; return r < 2 ? 0 : 11 - r }

export function validCpf(v?: string): boolean {
  const d = digits(v)
  if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false
  const n = [...d].map(Number)
  return dv(n.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]) === n[9] && dv(n.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === n[10]
}

export function validCnpj(v?: string): boolean {
  const d = digits(v)
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false
  const n = [...d].map(Number)
  return dv(n.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === n[12] && dv(n.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === n[13]
}

export const validZip = (v?: string) => digits(v).length === 8
export const validEmail = (v?: string) => /^\S+@\S+\.\S+$/.test(String(v ?? '').trim())
export const validPhone = (v?: string) => digits(v).length >= 10
export const validPassport = (v?: string) => /^[A-Z0-9]{6,12}$/i.test(String(v ?? '').trim())
export const validDate = (v?: string) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && !Number.isNaN(new Date(v + 'T12:00:00').getTime())
export const fullName = (v?: string) => String(v ?? '').trim().split(/\s+/).filter(Boolean).length >= 2

const mask = (d: string, pattern: string) => { let i = 0; let out = ''; for (const ch of pattern) { if (i >= d.length) break; out += ch === '0' ? d[i++] : ch } return out }
export const fmtCpf = (v: string) => mask(digits(v).slice(0, 11), '000.000.000-00')
export const fmtCnpj = (v: string) => mask(digits(v).slice(0, 14), '00.000.000/0000-00')
export const fmtZip = (v: string) => mask(digits(v).slice(0, 8), '00000-000')
export const fmtPhone = (v: string) => { const d = digits(v).slice(0, 11); return mask(d, d.length > 10 ? '(00) 00000-0000' : '(00) 0000-0000') }
