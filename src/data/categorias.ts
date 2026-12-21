// Categorias de idade e de peso. As tabelas de peso valem desde 01/08/2026 (IWF).
import type { Person } from './types'

export type Sexo = 'F' | 'M'
export type AgeCategory = 'Sub-12' | 'Sub-15' | 'Sub-17' | 'Sub-20' | 'Adulto'
export type WeightGroup = 'adulto' | 'youth' | 'olimpica'

export const WEIGHTS: Record<WeightGroup, Record<Sexo, number[]>> = {
  adulto: { M: [60, 65, 70, 75, 85, 95, 110], F: [49, 53, 57, 61, 69, 77, 86] },
  youth: { M: [55, 60, 65, 70, 75, 85, 95], F: [45, 49, 53, 57, 61, 69, 77] },
  olimpica: { M: [65, 75, 85, 95, 110], F: [53, 61, 69, 77, 86] },
}

export const WEIGHT_GROUP: Record<WeightGroup, string> = { adulto: 'Adulto e júnior', youth: 'Youth', olimpica: 'Olímpicas LA 2028' }

/** Vale a idade que a pessoa completa no ano, qualquer que seja o mês do aniversário. */
export function ageCategory(birth: string, year = new Date().getFullYear()): AgeCategory | '' {
  if (!/^\d{4}-/.test(birth)) return ''
  const a = year - Number(birth.slice(0, 4))
  return a <= 12 ? 'Sub-12' : a <= 15 ? 'Sub-15' : a <= 17 ? 'Sub-17' : a <= 20 ? 'Sub-20' : 'Adulto'
}

/** Até sub-17 vale a tabela Youth; sub-20 e adulto usam a tabela adulto e júnior. */
export const weightGroup = (age: AgeCategory | ''): WeightGroup => (age === 'Sub-12' || age === 'Sub-15' || age === 'Sub-17' ? 'youth' : 'adulto')

export function weightOptions(sex: Sexo, group: WeightGroup): string[] {
  const list = WEIGHTS[group][sex]
  return [...list.map((k) => `${k} kg`), `+${list[list.length - 1]} kg`]
}

/** Categoria em que um peso corporal se encaixa. */
export function weightCategoryFor(kg: number, sex: Sexo, group: WeightGroup): string {
  const list = WEIGHTS[group][sex]
  const c = list.find((k) => kg <= k)
  return c ? `${c} kg` : `+${list[list.length - 1]} kg`
}

type Sport = Pick<Person, 'birth' | 'gender' | 'bodyweightCategory' | 'weight'>

/** Categoria de peso: a última em que competiu; sem competição, a que corresponde ao peso informado. */
export function weightCategoryOf(p: Sport): string {
  if (p.bodyweightCategory) return p.bodyweightCategory
  return p.weight && p.gender ? weightCategoryFor(p.weight.kg, p.gender, weightGroup(ageCategory(p.birth))) : ''
}

/** Ex.: "61 kg · Adulto". */
export const sportCategory = (p?: Sport): string => (p ? [weightCategoryOf(p), ageCategory(p.birth)].filter(Boolean).join(' · ') : '')
