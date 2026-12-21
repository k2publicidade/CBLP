import { seedDb, type Db } from '../src/data/db'
import { apply, type ActionName, type ActionArgs } from '../src/domain/actions'

let n = 0
export const uidT = (p: string) => `${p}_t${(++n).toString(36).padStart(6, '0')}`
export const ctxOf = (userId: string, extra: Partial<{ actingInstitutionId: string; online: boolean; ip: string }> = {}) => ({ userId, online: true, now: new Date().toISOString(), uid: uidT, ...extra })

/** Banco de teste com estado: cada chamada aplica uma ação como um usuário. */
export function world() {
  let db: Db = seedDb()
  return {
    get db() { return db },
    as<N extends ActionName>(userId: string, name: N, args: ActionArgs<N>, extra?: Partial<{ actingInstitutionId: string; online: boolean; ip: string }>) {
      const r = apply(db, ctxOf(userId, extra), name, args)
      db = r.db
      return r.result
    },
  }
}
