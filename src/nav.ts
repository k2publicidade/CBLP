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
  /** Volta para um nível da pilha (caminho do topo no computador). */
  backTo: (depth: number) => void
}

export const useNav = create<NavState>((set, get) => ({
  stack: [{ name: 'home' }],
  push: (r) => { set((s) => ({ stack: [...s.stack, r] })); record(get().stack) },
  // Quem abriu a tela por um atalho não tem para onde voltar na pilha: vai para o início.
  back: () => {
    const old = get().stack
    if (old.length === 1 && old[0].name === 'home') return
    const stack: Route[] = old.length > 1 ? old.slice(0, -1) : [{ name: 'home' }]
    set({ stack })
    // Se a tela anterior é a entrada anterior do histórico, volta nela; senão cria uma entrada nova.
    if (ready && at > 0 && JSON.stringify(trail[at - 1]) === JSON.stringify(stack)) history.back()
    else record(stack)
  },
  reset: (r) => { set({ stack: [r] }); record(get().stack) },
  replace: (r) => { set((s) => ({ stack: [...s.stack.slice(0, -1), r] })); record(get().stack, true) },
  backTo: (depth) => { set((s) => ({ stack: s.stack.slice(0, Math.max(1, depth)) })); record(get().stack) },
}))

// ---------- Botões voltar e avançar do navegador ----------
// Cada tela vira uma entrada no histórico: o voltar do navegador, do mouse e do Android muda de tela, não fecha o app.

let ready = false
let at = 0
let trail: Route[][] = []
function record(stack: Route[], replace = false) {
  if (!ready) return
  const next = replace ? at : at + 1
  try { history[replace ? 'replaceState' : 'pushState']({ cblp: stack, at: next }, '') } catch { return /* ambiente sem histórico (ex.: página incorporada) */ }
  at = next
  trail = [...trail.slice(0, at), stack]
}

export function startHistory() {
  ready = true
  record(useNav.getState().stack, true)
  window.addEventListener('popstate', (e) => {
    const st = e.state as { cblp?: Route[]; at?: number } | null
    if (!Array.isArray(st?.cblp) || !st.cblp.length) return
    at = st.at ?? 0
    // Mesma tela: mantém o objeto para não recarregar o que está aberto.
    if (JSON.stringify(useNav.getState().stack) !== JSON.stringify(st.cblp)) useNav.setState({ stack: st.cblp })
  })
}

export const useRoute = () => useNav((s) => s.stack[s.stack.length - 1])
export const useGo = () => useNav((s) => s.push)

/** Contexto de permissões do usuário atual. */
export function useCtx(): Ctx {
  const db = useApp((s) => s.db)
  const userId = useApp((s) => s.userId)!
  const actingInstitutionId = useApp((s) => s.actingInstitutionId)
  return { db, userId, actingInstitutionId }
}
