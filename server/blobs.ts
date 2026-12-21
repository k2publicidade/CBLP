// Conteúdo dos arquivos (documentos e vídeos).
// - Supabase Storage em produção: o aparelho envia direto para o Storage por uma URL assinada (a Vercel limita o
//   tamanho do corpo das requisições), e o download sai por uma URL assinada de curta duração.
// - Disco local em desenvolvimento e na imagem Docker.
import fs from 'node:fs'
import path from 'node:path'

export interface UploadTarget { url: string; method: 'PUT'; headers: Record<string, string> }

export interface Blobs {
  kind: 'supabase' | 'disco'
  uploadTarget(id: string, mime: string): Promise<UploadTarget>
  /** Tamanho e tipo do arquivo já enviado, ou null se ainda não chegou. */
  stat(id: string): Promise<{ size: number; mime?: string } | null>
  remove(id: string): Promise<void>
  /** Resposta HTTP para abrir o arquivo (redirecionamento assinado ou o próprio conteúdo). */
  open(id: string, name: string, mime: string, download?: boolean): Promise<Response>
  /** Só disco: grava o corpo recebido. */
  putLocal?(id: string, body: ArrayBuffer): Promise<void>
}

export class DiskBlobs implements Blobs {
  kind = 'disco' as const
  constructor(private dir: string) {}
  async uploadTarget(id: string, mime: string): Promise<UploadTarget> {
    return { url: `/api/upload/local/${id}`, method: 'PUT', headers: { 'Content-Type': mime } }
  }
  async putLocal(id: string, body: ArrayBuffer) {
    fs.mkdirSync(this.dir, { recursive: true })
    fs.writeFileSync(path.join(this.dir, id), Buffer.from(body))
  }
  async stat(id: string) { try { return { size: fs.statSync(path.join(this.dir, id)).size } } catch { return null } }
  async remove(id: string) { fs.rmSync(path.join(this.dir, id), { force: true }) }
  async open(id: string, name: string, mime: string, download = false) {
    const buf = fs.readFileSync(path.join(this.dir, id))
    return new Response(buf, { headers: { 'Content-Type': mime, 'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(name)}`, 'Cache-Control': 'private, no-store' } })
  }
}

export class SupabaseBlobs implements Blobs {
  kind = 'supabase' as const
  private base: string
  constructor(url: string, private key: string, private bucket: string) { this.base = `${url.replace(/\/$/, '')}/storage/v1` }
  private auth() { return { Authorization: `Bearer ${this.key}`, apikey: this.key } }
  async uploadTarget(id: string, mime: string): Promise<UploadTarget> {
    const r = await fetch(`${this.base}/object/upload/sign/${this.bucket}/${id}`, { method: 'POST', headers: { ...this.auth(), 'Content-Type': 'application/json' }, body: '{}' })
    if (!r.ok) throw new Error(`Storage recusou a URL de envio (${r.status}): ${await r.text()}`)
    const j = (await r.json()) as { url: string }
    return { url: `${this.base}${j.url}`, method: 'PUT', headers: { 'Content-Type': mime, 'x-upsert': 'false' } }
  }
  async stat(id: string) {
    // A rota de informações mudou entre versões do Storage: tenta as conhecidas e, por fim, um HEAD.
    for (const p of [`/object/info/authenticated/${this.bucket}/${id}`, `/object/info/${this.bucket}/${id}`]) {
      const r = await fetch(`${this.base}${p}`, { headers: this.auth() })
      if (r.ok) {
        const j = (await r.json()) as { size?: number; content_type?: string; metadata?: { size?: number; mimetype?: string } }
        const n = Number(j.size ?? j.metadata?.size ?? 0)
        if (n > 0) return { size: n, mime: j.content_type ?? j.metadata?.mimetype }
      }
    }
    const h = await fetch(`${this.base}/object/authenticated/${this.bucket}/${id}`, { method: 'HEAD', headers: this.auth() })
    const n = Number(h.headers.get('content-length') ?? 0)
    return h.ok && n > 0 ? { size: n, mime: h.headers.get('content-type') ?? undefined } : null
  }
  async remove(id: string) {
    const r = await fetch(`${this.base}/object/${this.bucket}/${id}`, { method: 'DELETE', headers: this.auth() })
    if (!r.ok) console.error('[cblp] não foi possível apagar o arquivo recusado', id, r.status)
  }
  async open(id: string, name: string, _mime: string, download = false) {
    const r = await fetch(`${this.base}/object/sign/${this.bucket}/${id}`, { method: 'POST', headers: { ...this.auth(), 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 120 }) })
    if (!r.ok) throw new Error(`Storage recusou a URL de leitura (${r.status})`)
    const j = (await r.json()) as { signedURL?: string; signedUrl?: string }
    const signed = j.signedURL ?? j.signedUrl ?? ''
    const url = `${this.base}${signed.startsWith('/') ? '' : '/'}${signed}${download ? `&download=${encodeURIComponent(name)}` : ''}`
    return new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store', 'X-Filename': encodeURIComponent(name) } })
  }
}

export function createBlobs(cfg: { supabaseUrl: string; supabaseKey: string; bucket: string; uploadDir: string }): Blobs {
  if (cfg.supabaseUrl && cfg.supabaseKey) return new SupabaseBlobs(cfg.supabaseUrl, cfg.supabaseKey, cfg.bucket)
  // Na Vercel o disco da função é temporário: sem Supabase Storage os arquivos se perderiam.
  if (process.env.VERCEL) throw new Error('Na Vercel, defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY para guardar os arquivos.')
  return new DiskBlobs(cfg.uploadDir)
}
