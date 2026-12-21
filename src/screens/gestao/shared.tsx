import { Lock } from 'lucide-react'
import type { Db } from '../../data/db'
import type { Person } from '../../data/types'
import { similarity } from '../../data/util'
import { Empty, Screen } from '../../ui'

export function NoAccess({ title }: { title: string }) {
  return <Screen title={title} back><Empty icon={<Lock />} title="Acesso restrito" text="Esta área é liberada conforme o perfil e a instituição. Fale com a gestão se precisar de acesso." /></Screen>
}

/** Outro cadastro parecido: nome semelhante, ou mesmo nascimento e celular. */
export const dupOf = (db: Db, p: Person) => db.people.find((o) => o.id !== p.id && (similarity(o.name, p.name) >= 0.66 || (!!p.birth && o.birth === p.birth && !!p.phone && o.phone === p.phone)))
