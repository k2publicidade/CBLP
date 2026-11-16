import { Component, type ReactNode } from 'react'

/** Se uma tela quebrar, mostra uma saída clara em vez de uma tela branca. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error) { console.error('[cblp] erro na tela', error) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="grid h-full place-items-center bg-bg p-6 text-center">
        <div className="max-w-sm">
          <div className="font-display text-[26px] font-bold">Algo deu errado nesta tela</div>
          <p className="mt-2 text-[14.5px] text-muted">Seus dados estão salvos. Volte ao início e tente de novo. Se o problema continuar, abra uma solicitação para a CBLP.</p>
          <button className="mt-5 h-12 rounded-xl bg-primary px-5 font-semibold text-primary-ink" onClick={() => { this.setState({ error: null }); location.href = '/' }}>Voltar ao início</button>
        </div>
      </div>
    )
  }
}
