import { useState } from 'react'
import { UserRound, FileText, Link2, Users, ClipboardCheck, Bell, Moon, WifiOff, ShieldCheck, Lock, LogOut, RotateCcw, Building2, QrCode, Download, Trash2, Copy, Smartphone, Mail, Eye } from 'lucide-react'
import { useApp } from '../../data/store'
import { useCtx, useGo, useNav } from '../../nav'
import { activeGrants, isStaff, representedInstitutions, has } from '../../data/permissions'
import { PROFILES } from '../../data/labels'
import { Avatar, Banner, Button, Card, ConfirmSheet, KV, List, Pill, Row, Screen, Section, Segmented, Sheet, Toggle } from '../../ui'
import { ProfileTag, SituacaoPill, instName, personName } from '../../ui/domain'
import { date, dateTime, downloadText } from '../../data/util'
import { ContextSwitcher } from '../home'

export function Conta() {
  const c = useCtx()
  const go = useGo()
  const s = useApp()
  const reset = useNav((x) => x.reset)
  const me = c.db.people.find((p) => p.id === c.userId)!
  const grants = activeGrants(c.db, me.id)
  const [confirm, setConfirm] = useState<null | 'sair' | 'reset'>(null)
  const [prefs, setPrefs] = useState({ push: true, email: true, lock: false })
  const admin = isStaff(c) || has(c, 8, 9)
  return (
    <Screen title="Conta">
      <Card>
        <div className="flex items-center gap-3">
          <Avatar name={me.name} hue={me.avatarHue} size={58} />
          <div className="min-w-0 flex-1">
            <div className="font-display text-[22px] font-bold leading-tight">{me.name}</div>
            <div className="font-mono text-[12.5px] text-muted">{me.cblpId}</div>
            <div className="mt-1.5"><SituacaoPill s={me.status} /></div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">{grants.map((g) => <ProfileTag key={g.id} p={g.profile} />)}</div>
        {representedInstitutions(c.db, me.id).length > 0 && <div className="mt-3"><ContextSwitcher /></div>}
      </Card>

      <Section title="Cadastro">
        <List>
          <Row icon={<UserRound size={18} />} title="Meu cadastro" subtitle="Dados, funções e situação" onClick={() => go({ name: 'meu-cadastro' })} />
          {grants.length > 0 && <Row icon={<QrCode size={18} />} title="Carteirinha digital" onClick={() => go({ name: 'carteirinha' })} />}
          <Row icon={<Link2 size={18} />} title="Vínculos" onClick={() => go({ name: 'vinculos' })} />
          <Row icon={<FileText size={18} />} title="Meus documentos" onClick={() => go({ name: 'documentos' })} />
          <Row icon={<ClipboardCheck size={18} />} title="Minhas atividades" onClick={() => go({ name: 'minhas-atividades' })} />
          <Row icon={<Users size={18} />} title="Representação e comissão" onClick={() => go({ name: 'representacao' })} />
          {representedInstitutions(c.db, me.id).map((i) => <Row key={i.id} icon={<Building2 size={18} />} title={`Minha instituição · ${i.shortName}`} onClick={() => go({ name: 'minha-instituicao', id: i.id })} />)}
        </List>
      </Section>

      <Section title="Notificações">
        <Card className="flex flex-col gap-4">
          <Toggle id="pf-push" checked={prefs.push} onChange={(v) => setPrefs({ ...prefs, push: v })} label="Avisos no telefone" description="Demandas, respostas, vencimentos, treinos e cursos" />
          <Toggle id="pf-email" checked={prefs.email} onChange={(v) => setPrefs({ ...prefs, email: v })} label="E-mail" description="Comunicados e lembretes de prazo" />
          <Toggle id="pf-lock" checked={prefs.lock} onChange={(v) => setPrefs({ ...prefs, lock: v })} label="Mostrar prévia na tela bloqueada" description="Mesmo ligado, conteúdo restrito nunca aparece" />
        </Card>
      </Section>

      <Section title="Aparelho">
        <Card className="flex flex-col gap-4">
          <div className="flex items-center gap-3"><Moon size={19} className="text-muted" /><span className="flex-1 text-[15px] font-medium">Aparência</span></div>
          <Segmented size="sm" value={s.theme} onChange={s.setTheme} options={[{ value: 'system', label: 'Automática' }, { value: 'light', label: 'Clara' }, { value: 'dark', label: 'Escura' }]} />
          {s.mode === 'demo' && <Toggle id="pf-offline" checked={!s.online} onChange={(v) => { s.setOnline(!v); s.toast(v ? 'Modo sem conexão ativado' : 'Conectado novamente', 'info') }} label="Simular sem conexão" description={`Última sincronização: ${dateTime(s.lastSyncAt)}`} />}
          {s.mode === 'server' && <p className="text-[13px] text-muted">{s.online ? 'Conectado' : 'Sem conexão'} · última sincronização {dateTime(s.lastSyncAt)}{s.outbox.length ? ` · ${s.outbox.length} registro(s) aguardando envio` : ''}</p>}
        </Card>
      </Section>

      <Section title="Segurança e privacidade">
        <List>
          <Row icon={<ShieldCheck size={18} />} title="Verificação em duas etapas" subtitle={me.mfaEnabled ? 'Ativa · código no celular a cada novo aparelho' : admin ? 'Obrigatória para contas administrativas' : 'Recomendada'} trailing={me.mfaEnabled ? <Pill tone="ok">Ativa</Pill> : <Pill tone={admin ? 'warn' : 'neutral'}>Inativa</Pill>} chevron={false} />
          <Row icon={<Lock size={18} />} title="Privacidade e dados" subtitle="Finalidades, cópia dos dados, exclusão" onClick={() => go({ name: 'privacidade' })} />
        </List>
      </Section>

      <List>
        <Row icon={<LogOut size={18} />} title={s.mode === 'demo' ? 'Trocar de conta' : 'Sair'} subtitle={s.mode === 'demo' ? 'Voltar às contas de demonstração' : undefined} onClick={() => setConfirm('sair')} danger chevron={false} />
        {s.mode === 'demo' && <Row icon={<RotateCcw size={18} />} title="Restaurar dados de demonstração" onClick={() => setConfirm('reset')} danger chevron={false} />}
      </List>
      <p className="text-center text-[12px] text-muted">App CBLP · versão 1.0 · {s.mode === 'demo' ? 'demonstração' : 'produção'} · <a className="underline" href="/termos.html" target="_blank" rel="noreferrer">Termos</a> · <a className="underline" href="/privacidade.html" target="_blank" rel="noreferrer">Privacidade</a></p>

      <ConfirmSheet open={confirm === 'sair'} onClose={() => setConfirm(null)} title="Sair da conta?" description="Ao sair, os dados sincronizados guardados neste aparelho são removidos conforme a política definida. Registros ainda não enviados ficam guardados até a próxima conexão." confirmLabel="Sair" onConfirm={() => { reset({ name: 'home' }); s.logout() }} />
      <ConfirmSheet open={confirm === 'reset'} onClose={() => setConfirm(null)} title="Restaurar dados de demonstração?" description="Tudo o que foi criado ou alterado neste aparelho volta ao estado inicial." confirmLabel="Restaurar" tone="danger" onConfirm={() => { reset({ name: 'home' }); s.resetDemo(); s.toast('Dados restaurados') }} />
    </Screen>
  )
}

export function Contexto() {
  return <Screen title="Atuar como" back><ContextSwitcher /></Screen>
}

export function Privacidade() {
  const c = useCtx()
  const s = useApp()
  const go = useGo()
  const me = c.db.people.find((p) => p.id === c.userId)!
  const [json, setJson] = useState<string | null>(null)
  const [del, setDel] = useState(false)
  const exportData = () => {
    const data = {
      pessoa: { ...me, avatarHue: undefined },
      funcoes: c.db.grants.filter((g) => g.personId === me.id),
      vinculos: c.db.vinculos.filter((v) => v.personId === me.id),
      documentos: c.db.documents.filter((d) => d.ownerId === me.id).map((d) => ({ tipo: d.type, situacao: d.status, validade: d.validUntil, versoes: d.versions.length })),
      demandas: c.db.demands.filter((d) => d.authorId === me.id || d.recipientId === me.id).map((d) => ({ protocolo: d.protocol, assunto: d.subject, situacao: d.status })),
      treinos: c.db.executions.filter((e) => e.athleteId === me.id).length,
      cursos: c.db.enrollments.filter((e) => e.personId === me.id).map((e) => ({ curso: c.db.courses.find((k) => k.id === e.courseId)?.title, situacao: e.status })),
      geradoEm: new Date().toISOString(),
    }
    const text = JSON.stringify(data, null, 2)
    s.log('Exportou os próprios dados (LGPD)', me.name)
    downloadText(`meus-dados-cblp.json`, text, 'application/json')
    setJson(text)
  }
  return (
    <Screen title="Privacidade e dados" back subtitle="Você controla seus dados. Cada acesso e alteração fica registrado.">
      <KV items={[['Consentimento', me.lgpdConsentAt ? `Aceito em ${date(me.lgpdConsentAt)}` : 'Pendente'], ['Finalidade', 'Identificação esportiva, vínculos, filiação, demandas, treinos e cursos'], ['Dados de saúde', 'Só você, seu responsável e quem você autorizar'], ['No aparelho', 'Cópia limitada para uso sem conexão, apagada ao sair ou ao perder o vínculo']]} />
      <Section title="Quem acessou seus dados recentemente">
        <List>{c.db.audit.filter((a) => a.target === me.name && a.actorId !== me.id).slice(0, 5).map((a) => <Row key={a.id} icon={<Eye size={17} />} title={`${personName(a.actorId)} · ${a.action}`} subtitle={dateTime(a.at)} />)}
          {!c.db.audit.some((a) => a.target === me.name && a.actorId !== me.id) && <Row title="Nenhum acesso de terceiros registrado" />}</List>
      </Section>
      <List>
        <Row icon={<Download size={18} />} title="Baixar cópia dos meus dados" subtitle="Formato aberto (JSON)" onClick={exportData} />
        <Row icon={<Trash2 size={18} />} title="Pedir exclusão de dados" subtitle="Abre uma solicitação para análise" onClick={() => setDel(true)} danger />
      </List>
      <Banner tone="info">Alguns registros precisam ser mantidos por obrigação legal ou esportiva, como resultados homologados e o histórico de filiação. A equipe explica o que pode ser excluído.</Banner>
      <Sheet open={json != null} onClose={() => setJson(null)} title="Seus dados" description="Se o download não iniciar, copie o conteúdo.">
        <textarea readOnly value={json ?? ''} className="h-64 w-full rounded-xl border border-line bg-surface-2 p-3 font-mono text-[11px]" aria-label="Dados exportados" />
        <Button variant="secondary" icon={<Copy size={16} />} onClick={() => navigator.clipboard?.writeText(json ?? '').then(() => s.toast('Copiado'), () => s.toast('Selecione e copie manualmente', 'info'))}>Copiar</Button>
      </Sheet>
      <ConfirmSheet open={del} onClose={() => setDel(false)} title="Pedir exclusão de dados" description="A solicitação vai para a equipe de Atendimento, que responde pelo app." confirmLabel="Enviar pedido" reason={{ label: 'O que você quer excluir', required: true, placeholder: 'Ex.: meu endereço e telefone.' }}
        onConfirm={(r) => { const id = s.createDemand({ flow: 'atendimento', type: 't_duvida', subject: 'Pedido de exclusão de dados (LGPD)', description: r, priority: 'normal' }); s.toast('Pedido enviado'); go({ name: 'demanda', id }) }} />
    </Screen>
  )
}

export { Smartphone, Mail, PROFILES, instName }
