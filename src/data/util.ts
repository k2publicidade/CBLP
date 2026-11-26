export const DAY = 86400000

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`
}

/** Data ISO relativa a hoje (dias), com hora opcional. */
export function rel(days: number, hour = 10, min = 0): string {
  const d = new Date()
  d.setHours(hour, min, 0, 0)
  return new Date(d.getTime() + days * DAY).toISOString()
}

export function relDate(days: number): string {
  return rel(days).slice(0, 10)
}

const fmtDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const fmtShort = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
const fmtTime = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const fmtWeek = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })

export const date = (iso?: string) => (iso ? fmtDate.format(new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)) : '—')
export const dateShort = (iso?: string) => (iso ? fmtShort.format(new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)).replace('.', '') : '—')
export const time = (iso: string) => fmtTime.format(new Date(iso))
export const dateTime = (iso: string) => `${date(iso)} às ${time(iso)}`
export const weekday = (iso: string) => fmtWeek.format(new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)).replace(/\./g, '')

export function ago(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.round(diff / 60000)
  if (m < 1) return 'agora'
  if (m < 60) return `há ${m} min`
  const h = Math.round(m / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.round(h / 24)
  if (d === 1) return 'ontem'
  if (d < 30) return `há ${d} dias`
  return date(iso)
}

/** Dias até a data (negativo = vencido). */
export function daysUntil(iso: string): number {
  if (iso.length === 10) {
    const a = new Date(iso + 'T00:00:00')
    const n = new Date(); n.setHours(0, 0, 0, 0)
    return Math.round((a.getTime() - n.getTime()) / DAY)
  }
  return Math.ceil((new Date(iso).getTime() - Date.now()) / DAY)
}

export function dueLabel(iso: string): { text: string; tone: 'danger' | 'warn' | 'neutral' } {
  const d = daysUntil(iso)
  if (d < 0) return { text: `Vencida há ${-d} ${-d === 1 ? 'dia' : 'dias'}`, tone: 'danger' }
  if (d === 0) return { text: 'Vence hoje', tone: 'warn' }
  if (d <= 2) return { text: `Vence em ${d} ${d === 1 ? 'dia' : 'dias'}`, tone: 'warn' }
  return { text: `Prazo ${dateShort(iso)}`, tone: 'neutral' }
}

export function age(birth: string): number {
  const b = new Date(birth + 'T12:00:00')
  const n = new Date()
  let a = n.getFullYear() - b.getFullYear()
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--
  return a
}

export function initials(name: string): string {
  const p = name.replace(/^(Dra?\.|Sr\.|Sra\.)\s+/, '').split(/\s+/).filter(Boolean)
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase()
}

export function firstName(name: string): string {
  return name.replace(/^(Dra?\.|Sr\.|Sra\.)\s+/, '').split(' ')[0]
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

export function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Similaridade simples para sinalizar possíveis duplicidades (nunca une automaticamente). */
export function similarity(a: string, b: string): number {
  const ta = new Set(normalize(a).split(/\s+/))
  const tb = new Set(normalize(b).split(/\s+/))
  let inter = 0
  ta.forEach((t) => tb.has(t) && inter++)
  return inter / Math.max(ta.size, tb.size)
}

export function maskCpf(cpf?: string): string {
  if (!cpf) return '—'
  const d = cpf.replace(/\D/g, '')
  return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`
}

export function pct(n: number, d: number): number {
  return d === 0 ? 0 : Math.round((n / d) * 100)
}

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ')
}

export function downloadText(fileName: string, text: string, mime = 'text/csv'): boolean {
  try {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    a.remove()
    return true
  } catch {
    return false
  }
}

export function toCsv(rows: Record<string, string | number | undefined>[]): string {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0])
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [cols.join(';'), ...rows.map((r) => cols.map((c) => esc(r[c])).join(';'))].join('\n')
}
