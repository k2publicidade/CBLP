import { create } from 'zustand'
import type { Route } from './data/types'
import { useApp } from './data/store'
import type { Ctx } from './data/permissions'

interface NavState {
  stack: Route[]
  push: (r: Route) => void
  back: () => void
  /** Troca de aba: zera a pilha. */
  reset: (r: Route) => void
  replace: (r: Route) => void
}

export const useNav = create<NavState>((set) => ({
  stack: [{ name: 'home' }],
  push: (r) => set((s) => ({ stack: [...s.stack, r] })),
  back: () => set((s) => ({ stack: s.stack.length > 1 ? s.stack.slice(0, -1) : s.stack })),
  reset: (r) => set({ stack: [r] }),
  replace: (r) => set((s) => ({ stack: [...s.stack.slice(0, -1), r] })),
}))

export const useRoute = () => useNav((s) => s.stack[s.stack.length - 1])
export const useGo = () => useNav((s) => s.push)

/** Contexto de permissões do usuário atual. */
export function useCtx(): Ctx {
  const db = useApp((s) => s.db)
  const userId = useApp((s) => s.userId)!
  const actingInstitutionId = useApp((s) => s.actingInstitutionId)
  return { db, userId, actingInstitutionId }
}
