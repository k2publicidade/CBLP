import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Award, Copy, ShieldCheck, Ban, PenLine, Lock } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo } from '../../nav'
import { canManageCourses, isGuardianOf } from '../../data/permissions'
import { Screen, Button, Empty, Banner, ConfirmSheet, KV } from '../../ui'
import { date } from '../../data/util'

export const verifyUrl = (code: string) => `https://app.cblp.org.br/verificar/${code}`

export function QrSvg({ text, size = 112 }: { text: string; size?: number }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    QRCode.toString(text, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#0B1E3A', light: '#FFFFFF' } }).then(setSvg).catch(() => setSvg(''))
  }, [text])
  return <div role="img" aria-label="QR code de verificação" style={{ width: size, height: size }} className="[&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
}

export function CertificadoView({ id }: { id: string }) {
  const c = useCtx()
  const go = useGo()
  const setStatus = useApp((s) => s.setCertificateStatus)
  const toast = useApp((s) => s.toast)
  const [sheet, setSheet] = useState<'invalidar' | 'corrigir' | null>(null)
  const cert = c.db.certificates.find((x) => x.id === id)
  const staff = canManageCourses(c)
  if (!cert) return <Screen title="Certificado" back><Empty icon={<Award />} title="Certificado não encontrado" /></Screen>
  const allowed = cert.personId === c.userId || isGuardianOf(c, cert.personId) || staff
  if (!allowed) return <Screen title="Certificado" back><Empty icon={<Lock />} title="Acesso restrito" text="Apenas o titular, o responsável e a equipe autorizada podem ver este certificado. Para conferir autenticidade, use a verificação pública pelo código." /></Screen>
  const co = c.db.courses.find((x) => x.id === cert.courseId)
  const person = c.db.people.find((p) => p.id === cert.personId)
  const invalid = cert.status === 'invalidado'

  const copy = async () => {
    try { await navigator.clipboard.writeText(cert.code); toast('Código copiado') } catch { toast('Selecione o código para copiar', 'info') }
  }

  return (
    <Screen title="Certificado" back
      footer={
        <div className="flex flex-col gap-2">
          <Button full size="lg" icon={<ShieldCheck size={18} />} onClick={() => go({ name: 'verificar', code: cert.code })}>Conferir autenticidade</Button>
          {staff && (
            <div className="flex gap-2">
              <Button full variant="secondary" size="sm" icon={<PenLine size={15} />} onClick={() => setSheet('corrigir')}>Registrar correção</Button>
              <Button full variant="secondary" size="sm" icon={<Ban size={15} />} disabled={invalid} onClick={() => setSheet('invalidar')} className="text-danger">Invalidar</Button>
            </div>
          )}
        </div>
      }>
      {invalid && <Banner tone="danger" title="Certificado invalidado">{cert.statusNote}</Banner>}
      {cert.status === 'corrigido' && <Banner tone="info" title="Certificado corrigido">{cert.statusNote}</Banner>}

      {/* Documento com aparência fixa (papel), igual nos dois temas. */}
      <div className="relative overflow-hidden rounded-2xl border shadow-card" style={{ background: '#FFFFFF', color: '#0E1A2E', borderColor: '#E8B23A' }}>
        <div className="h-2" style={{ background: 'linear-gradient(90deg, #0B1E3A 0 70%, #E8B23A 70%)' }} />
        <svg className="pointer-events-none absolute -right-16 -top-10 opacity-[.07]" width="220" height="220" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="48" fill="#0B1E3A" /><circle cx="50" cy="50" r="30" fill="#FFFFFF" /><circle cx="50" cy="50" r="10" fill="#0B1E3A" />
        </svg>
        <div className={`relative flex flex-col gap-4 p-5 ${invalid ? 'opacity-50' : ''}`}>
          <div className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-lg" style={{ background: '#0B1E3A', color: '#E8B23A' }}><Award size={20} /></span>
            <div className="leading-tight">
              <div className="font-display text-[15px] font-bold tracking-wide">CBLP</div>
              <div className="text-[11px]" style={{ color: '#56647B' }}>Confederação Brasileira de Levantamento de Pesos</div>
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[.14em]" style={{ color: '#A9560A' }}>Certificado de conclusão</div>
            <p className="mt-2 text-[14px] leading-relaxed" style={{ color: '#3B4A60' }}>Certificamos que</p>
            <div className="font-display text-[28px] font-bold leading-tight">{person?.name}</div>
            <p className="mt-1 text-[14px] leading-relaxed" style={{ color: '#3B4A60' }}>
              concluiu o curso <strong style={{ color: '#0E1A2E' }}>{co?.title}</strong>, com carga horária de {cert.hours} horas{co?.turma ? `, turma ${co.turma}` : ''}.
            </p>
          </div>
          <div className="flex items-end justify-between gap-4 border-t pt-4" style={{ borderColor: '#E3E7EE' }}>
            <div className="min-w-0 text-[12px]" style={{ color: '#56647B' }}>
              <div>Emitido em <strong style={{ color: '#0E1A2E' }}>{date(cert.issuedAt)}</strong></div>
              <div className="mt-1">Matrícula {person?.cblpId}</div>
              <div className="mt-2 font-mono text-[12.5px] font-medium [overflow-wrap:anywhere]" style={{ color: '#0E1A2E' }}>{cert.code}</div>
            </div>
            <QrSvg text={verifyUrl(cert.code)} size={92} />
          </div>
        </div>
      </div>

      <KV items={[
        ['Situação', cert.status === 'valido' ? 'Válido' : cert.status === 'invalidado' ? 'Invalidado' : 'Corrigido'],
        ['Código', <button onClick={copy} className="inline-flex items-center gap-1.5 font-mono text-[13px] text-primary">{cert.code}<Copy size={14} /></button>],
        ['Verificação', <span className="text-[13px] [overflow-wrap:anywhere]">{verifyUrl(cert.code)}</span>],
      ]} />
      <p className="text-[12.5px] text-muted">A verificação pública mostra apenas nome, curso, carga horária, data e situação — nenhum outro dado do participante.</p>

      <ConfirmSheet open={sheet === 'invalidar'} onClose={() => setSheet(null)} tone="danger" title="Invalidar certificado"
        description="O certificado deixa de ser aceito na verificação pública. O registro e o motivo ficam no histórico."
        confirmLabel="Invalidar" reason={{ label: 'Motivo da invalidação', required: true, placeholder: 'Ex.: emitido para matrícula cancelada' }}
        onConfirm={(r) => { setStatus(cert.id, 'invalidado', r); toast('Certificado invalidado') }} />
      <ConfirmSheet open={sheet === 'corrigir'} onClose={() => setSheet(null)} title="Registrar correção"
        description="Use para corrigir dados como nome ou carga horária. O código continua o mesmo e a correção fica registrada."
        confirmLabel="Registrar correção" reason={{ label: 'O que foi corrigido', required: true, placeholder: 'Ex.: nome social atualizado a pedido do titular' }}
        onConfirm={(r) => { setStatus(cert.id, 'corrigido', r); toast('Correção registrada') }} />
    </Screen>
  )
}
