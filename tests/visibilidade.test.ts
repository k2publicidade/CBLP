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

  it('dados de saúde: titular, responsável e Registro; nunca a federação', () => {
    expect(ver('p_ana').documents.some((d) => d.id === 'doc2')).toBe(true)
    expect(ver('p_claudia').documents.some((d) => d.id === 'doc5')).toBe(true) // atestado do Pedro
    expect(ver('p_claudia').documents.some((d) => d.id === 'doc2')).toBe(false)
    expect(ver('p_roberto').documents.some((d) => d.restricted)).toBe(false)
    expect(ver('p_rafael').documents.some((d) => d.id === 'doc2')).toBe(true)
    expect(ver('p_juliana').documents.some((d) => d.id === 'doc2')).toBe(false) // Atendimento não vê saúde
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
    expect(v.people.some((p) => p.id === 'p_mariana')).toBe(false)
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
