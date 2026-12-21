import { useState } from 'react'
import { Camera, Check, FileText, Upload } from 'lucide-react'
import { useApp } from '../data/store'
import { api } from '../data/backend'
import { DOC } from '../data/campos'
import { bytes, cx } from '../data/util'
import type { PickedFile } from './index'
import { samplePhoto, thumbnail } from './foto'

/** Junta frente e verso numa única imagem, uma sobre a outra. */
async function joinSides(front: File, back: File): Promise<File> {
  const load = (f: File) => new Promise<HTMLImageElement>((ok, no) => {
    const img = new Image(); const url = URL.createObjectURL(f)
    img.onload = () => { URL.revokeObjectURL(url); ok(img) }
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('Não conseguimos ler esta imagem. Use JPG ou PNG, ou um PDF com os dois lados.')) }
    img.src = url
  })
  const [a, b] = [await load(front), await load(back)]
  const w = Math.min(1600, Math.max(a.naturalWidth, b.naturalWidth))
  const ha = Math.round(a.naturalHeight * (w / a.naturalWidth)), hb = Math.round(b.naturalHeight * (w / b.naturalWidth))
  const cv = document.createElement('canvas'); cv.width = w; cv.height = ha + hb + 24
  const g = cv.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, cv.height)
  g.drawImage(a, 0, 0, w, ha); g.drawImage(b, 0, ha + 24, w, hb)
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/jpeg', 0.86))
  if (!blob) throw new Error('Não foi possível juntar as imagens. Envie um PDF com os dois lados.')
  return new File([blob], 'frente-e-verso.jpg', { type: 'image/jpeg' })
}

/** Documento do cadastro. Frente e verso viram um arquivo só; foto e logo também geram a miniatura. */
export function DocPick({ id, type, value, onChange, onPhoto, photo, hint, optional, error }: {
  id: string; type: string; value?: PickedFile; onChange: (f?: PickedFile) => void; onPhoto?: (dataUrl?: string) => void; photo?: string; hint?: string; optional?: boolean; error?: boolean
}) {
  const server = useApp((s) => s.mode === 'server')
  const toast = useApp((s) => s.toast)
  const [front, setFront] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const picture = type === DOC.photo || type === DOC.logo
  const two = type.includes('frente e verso')

  const finish = async (f: File) => {
    if (f.size > 10 * 1024 * 1024) { toast('Arquivo maior que 10 MB.', 'danger'); return }
    setBusy(true)
    try {
      const thumb = picture ? (type === DOC.photo ? await thumbnail(f) : await thumbnail(f, 240, 240)) : undefined
      if (picture && !thumb) throw new Error('Não conseguimos ler esta imagem. Use uma foto JPG ou PNG.')
      if (server) { const r = await api.upload(f); onChange({ name: r.fileName, size: r.size, fileId: r.fileId }) }
      else onChange({ name: f.name, size: f.size })
      if (picture) onPhoto?.(thumb)
      setFront(null)
    } catch (e) { toast(e instanceof Error ? e.message : 'Falha no envio do arquivo.', 'danger') }
    finally { setBusy(false) }
  }
  const choose = async (f: File) => {
    if (two && !front && f.type.startsWith('image/')) { setFront(f); return }
    if (two && front && f.type.startsWith('image/')) {
      setBusy(true)
      try { await finish(await joinSides(front, f)) } catch (e) { toast(e instanceof Error ? e.message : 'Falha ao ler a imagem.', 'danger') } finally { setBusy(false) }
      return
    }
    await finish(f)
  }
  const sample = () => { onChange({ name: `${picture ? 'foto' : 'documento'}-exemplo.${picture ? 'jpg' : 'pdf'}`, size: 320000 }); if (picture) onPhoto?.(samplePhoto(type === DOC.logo ? 25 : 215)); setFront(null) }

  const done = !!value
  const label = busy ? 'Enviando…' : front ? 'Adicionar verso' : done ? 'Trocar' : two ? 'Enviar frente' : 'Enviar'
  return (
    <div className={cx('rounded-2xl border bg-surface p-3.5', error && !done ? 'border-danger' : 'border-line')} data-doc={type}>
      <div className="flex items-start gap-3">
        {picture && photo ? <img src={photo} alt="Miniatura" className="h-14 w-11 shrink-0 rounded-lg object-cover" />
          : <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', done ? 'bg-ok-soft text-ok' : 'bg-primary-soft text-primary')}>{done ? <Check size={20} /> : picture ? <Camera size={20} /> : <FileText size={20} />}</span>}
        <div className="min-w-0 flex-1">
          <div className="text-[14.5px] font-semibold leading-snug">{type}{optional && <span className="font-normal text-muted"> (pode enviar depois)</span>}</div>
          <div className={cx('mt-0.5 text-[12.5px]', error && !done ? 'text-danger' : 'text-muted')}>
            {done ? <span className="block truncate">{value!.name} · {bytes(value!.size)}</span> : front ? 'Frente recebida. Agora envie o verso.' : hint ?? (picture ? 'JPG ou PNG, rosto visível' : two ? 'Fotos da frente e do verso, ou um PDF com os dois' : 'PDF, JPG ou PNG até 10 MB')}
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <label htmlFor={id} className={cx('inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold', done ? 'border border-line' : 'bg-primary text-primary-ink', busy && 'pointer-events-none opacity-60')}><Upload size={15} />{label}</label>
            <input id={id} type="file" className="sr-only" disabled={busy} accept={picture ? 'image/jpeg,image/png,image/webp' : 'application/pdf,image/*'} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) choose(f) }} />
            {front && !busy && <button type="button" className="h-9 rounded-lg px-2 text-[13px] font-semibold text-primary" onClick={() => finish(front)}>Só tem um lado</button>}
            {!server && !done && !front && <button type="button" onClick={sample} className="h-9 rounded-lg border border-line px-3 text-[13px] font-semibold">Usar exemplo</button>}
          </div>
        </div>
      </div>
    </div>
  )
}
