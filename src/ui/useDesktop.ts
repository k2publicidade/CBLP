import { useSyncExternalStore } from 'react'

/** Computador: a partir de 1024 px a versão de PC abre sozinha (menu lateral, tabelas, duas colunas). */
const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 1024px)') : null
const subscribe = (fn: () => void) => {
  if (!query) return () => {}
  // Safari antigo só tem addListener.
  if (query.addEventListener) { query.addEventListener('change', fn); return () => query.removeEventListener('change', fn) }
  query.addListener(fn); return () => query.removeListener(fn)
}
export const useDesktop = () => useSyncExternalStore(subscribe, () => !!query?.matches, () => false)
