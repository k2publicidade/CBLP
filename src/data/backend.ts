// Conexão com o servidor do App CBLP.
// Sem VITE_API_URL o app roda em modo demonstração (tudo no aparelho, com dados fictícios).
// Com VITE_API_URL (ou "/" quando o servidor entrega o próprio app) as ações vão para a API,
// que verifica permissões e devolve somente o que o usuário pode ver.
import type { Db } from './db'

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {}
export const API_URL: string = (env.VITE_API_URL ?? '').replace(/\/$/, '')
export const SERVER_MODE = env.VITE_MODE === 'server' || !!env.VITE_API_URL

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...init })
  } catch {
    throw new ApiError('Sem conexão com o servidor. Seus dados ficam salvos e serão enviados quando a conexão voltar.', 0)
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(body.error ?? 'Não foi possível concluir. Tente de novo.', res.status)
  return body as T
}

export interface ServerState { userId: string | null; db: Db; serverTime: string }

export const api = {
  state: () => call<ServerState>('/api/state'),
  requestCode: (email: string) => call<{ ok: true; devCode?: string }>('/api/auth/code', { method: 'POST', body: JSON.stringify({ email }) }),
  verify: (email: string, code: string) => call<ServerState>('/api/auth/verify', { method: 'POST', body: JSON.stringify({ email, code }) }),
  logout: () => call<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  action: <R = unknown>(name: string, args: unknown, ctx: { actingInstitutionId?: string; online: boolean }) =>
    call<{ result: R; db: Db; serverTime: string }>('/api/action', { method: 'POST', body: JSON.stringify({ name, args, ...ctx }) }),
  verifyPublic: (code: string) => call<{ ok: boolean; kind?: string; rows?: [string, string][]; note?: string; outdated?: boolean }>(`/api/verificar/${encodeURIComponent(code)}`),
  async upload(file: File): Promise<{ fileId: string; size: number; fileName: string }> {
    const fd = new FormData(); fd.append('file', file)
    const res = await fetch(`${API_URL}/api/upload`, { method: 'POST', body: fd, credentials: 'include' }).catch(() => null)
    if (!res) throw new ApiError('Sem conexão para enviar o arquivo.', 0)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new ApiError(body.error ?? 'Falha no envio do arquivo.', res.status)
    return body
  },
}
