import { describe, it, expect } from 'vitest'
import { seedDb } from '../src/data/db'
import { visibleDb } from '../src/domain/visibility'

const db = seedDb()
const ver = (id: string, acting?: string) => visibleDb(db, id, acting)

describe('o servidor entrega a cada pessoa só o que ela pode ver', () => {
  it('atleta não recebe notas internas nem demandas internas', () => {
    const v = ver('p_ana')
    expect(v.demands.find((d) => d.id === 'd1')!.events.some((e) => e.visibility === 'interna')).toBe(false)
    expect(v.demands.some((d) => d.id === 'd7')).toBe(false)
    expect(v.demands.some((d) => d.id === 'd8')).toBe(false) // demanda de outra atleta
  })

  it('equipe interna recebe as notas internas', () => {
    expect(ver('p_juliana').demands.find((d) => d.id === 'd1')!.events.some((e) => e.visibility === 'interna')).toBe(true)
  })

  it('imagem do documento: titular, responsável e equipe interna; os demais só sabem se foi conferido', () => {
    const doc = (id: string, d: string) => ver(id).documents.find((x) => x.id === d)
    expect(doc('p_ana', 'doc2')!.versions.length).toBeGreaterThan(0)
    expect(doc('p_claudia', 'doc5')!.versions.length).toBeGreaterThan(0) // atestado do Pedro
    expect(doc('p_claudia', 'doc2')).toBeUndefined()
    for (const id of ['p_rafael', 'p_juliana', 'p_helena', 'p_sonia']) expect(doc(id, 'doc2')!.versions.length).toBeGreaterThan(0) // todos os setores consultam
    for (const id of ['p_roberto', 'p_tatiane', 'p_carlos']) {
      expect(doc(id, 'doc2')).toMatchObject({ redacted: true, versions: [], status: 'aprovado' })
      expect(ver(id).documents.filter((d) => d.ownerKind === 'pessoa' && d.ownerId !== id).every((d) => d.redacted && !d.versions.length)).toBe(true)
    }
    expect(doc('p_lucas', 'doc2')).toBeUndefined()
  })

  it('documentos dos funcionários da CBLP: só Gestor, Secretaria e Jurídico', () => {
    const sees = (id: string) => ver(id).documents.some((d) => d.ownerId === 'p_helena' && d.versions.length > 0)
    for (const id of ['p_marcos', 'p_rafael', 'p_otavio', 'p_helena']) expect(sees(id)).toBe(true)
    for (const id of ['p_igor', 'p_sonia', 'p_denise', 'p_renato']) expect(sees(id)).toBe(false)
    expect(ver('p_igor').people.find((p) => p.id === 'p_helena')!.cpf).toBeUndefined()
  })

  it('tarefas: Gestor e Presidência veem as de todos os setores; os demais, só as suas', () => {
    const ids = (id: string) => ver(id).demands.map((d) => d.id)
    expect(ids('p_marcos').length).toBe(db.demands.length)
    expect(ids('p_renato').length).toBe(db.demands.length)
    expect(ids('p_sonia')).toEqual(['d8'])
    expect(ids('p_igor')).toEqual(['d4'])
    expect(ids('p_rafael')).toContain('d3') // pedido novo, ainda na fila da Secretaria
    expect(ids('p_rafael')).not.toContain('d8')
  })

  it('registro de acessos: Gestor, Presidência e Integridade; o titular vê quem abriu os seus documentos', () => {
    for (const id of ['p_marcos', 'p_renato', 'p_denise']) expect(ver(id).accessLog.length).toBe(db.accessLog.length)
    expect(ver('p_sonia').accessLog.length).toBe(0)
    expect(ver('p_ana').accessLog.map((a) => a.actorId)).toEqual(['p_helena'])
  })

  it('mensagens e atendimentos só para quem participa (e o responsável do menor)', () => {
    expect(ver('p_ana').messages.length).toBe(3)
    expect(ver('p_lucas').messages.length).toBe(0)
    expect(ver('p_marcos').messages.length).toBe(0)
    expect(ver('p_helena').messages.map((m) => m.id)).toEqual(['m3'])
    expect(ver('p_luiza').attendances.length).toBe(1)
    expect(ver('p_marcos').attendances.length).toBe(0)
    expect(ver('p_carlos').attendances.length).toBe(0)
  })

  it('treinos: treinador vinculado e comissão sim; treinador sem vínculo e gestão não', () => {
    expect(ver('p_carlos').executions.some((e) => e.athleteId === 'p_ana')).toBe(true)
    expect(ver('p_luiza').executions.some((e) => e.athleteId === 'p_ana')).toBe(true)
    expect(ver('p_diego').executions.some((e) => e.athleteId === 'p_ana')).toBe(false)
    expect(ver('p_marcos').executions.length).toBe(0) // sem acesso automático a dados individuais restritos
    expect(ver('p_claudia').executions.every((e) => e.athleteId === 'p_pedro')).toBe(true)
  })

  it('gabarito das avaliações não vai para o aluno', () => {
    expect(ver('p_ana').courses.flatMap((c) => c.quiz.questions).every((q) => q.correct === -1)).toBe(true)
    expect(ver('p_helena').courses.flatMap((c) => c.quiz.questions).some((q) => q.correct >= 0)).toBe(true)
  })

  it('contatos e documentos de terceiros não vazam', () => {
    const v = ver('p_ana')
    const carlos = v.people.find((p) => p.id === 'p_carlos')!
    expect(carlos.email).toBe('')
    expect(carlos.phone).toBe('')
    const mariana = v.people.find((p) => p.id === 'p_mariana') // só o nome, pela inscrição na mesma competição
    expect(mariana).toMatchObject({ name: 'Mariana Okada', email: '', phone: '', birth: '', cblpId: '' })
    expect(mariana!.cpf).toBeUndefined()
    expect(v.notifications.every((n) => n.personId === 'p_ana')).toBe(true)
  })

  it('federação vê vínculos do seu âmbito, não os de outro estado', () => {
    const v = ver('p_roberto')
    expect(v.vinculos.some((x) => x.institutionId === 'i_forca')).toBe(true)
    expect(v.vinculos.some((x) => x.institutionId === 'i_ferro')).toBe(false)
    expect(v.people.find((p) => p.id === 'p_ana')!.email).toBe('')
  })

  it('auditoria completa só para a equipe interna', () => {
    expect(ver('p_ana').audit.every((a) => a.actorId === 'p_ana' || a.target === 'Ana Beatriz Costa')).toBe(true)
    expect(ver('p_marcos').audit.length).toBe(db.audit.length)
  })
})

describe('visitante sem login', () => {
  it('recebe só dados públicos de referência', () => {
    const v = visibleDb(db, '')
    expect(v.people).toHaveLength(0)
    expect(v.grants).toHaveLength(0)
    expect(v.demands).toHaveLength(0)
    expect(v.institutions.every((i) => !i.email && !i.cnpj)).toBe(true)
    expect(v.courses.flatMap((c) => c.quiz.questions).every((q) => q.correct === -1)).toBe(true)
  })
})
