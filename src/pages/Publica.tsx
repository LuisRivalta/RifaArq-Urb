import { useEffect, useRef, useState } from 'react'
import { Grade } from '../components/Grade'
import { Ranking } from '../components/Ranking'
import { CompartilharRifa } from '../components/CompartilharRifa'
import { supabase } from '../lib/supabase'
import { TOTAL_NUMEROS, mesmoConjunto } from '../lib/numeros'

type Resultado = { numero: number; vendedor: string }

export default function Publica(_props: { codigo?: string }) {
  const [vendidos, setVendidos] = useState<Set<number> | null>(null)
  const [ranking, setRanking] = useState<{ vendedor: string; quantidade: number }[]>([])
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [erro, setErro] = useState(false)
  const dialogo = useRef<HTMLDialogElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    let vivo = true
    async function carregar() {
      try {
        const [n, r, s] = await Promise.all([
          supabase.from('numeros_vendidos').select('numero'),
          supabase.from('ranking').select('vendedor, quantidade'),
          supabase.from('resultado').select('numero, vendedor').limit(1),
        ])
        if (n.error || r.error || s.error) throw new Error('falha')
        if (!vivo) return
        const novo = new Set(n.data.map((x) => x.numero as number))
        setVendidos((a) => (mesmoConjunto(a, novo) ? a : novo))
        setRanking(r.data as { vendedor: string; quantidade: number }[])
        setResultado((s.data[0] as Resultado | undefined) ?? null)
        setErro(false)
      } catch {
        if (vivo) setErro(true)
      }
    }
    carregar()
    const id = setInterval(carregar, 30_000)
    return () => {
      vivo = false
      clearInterval(id)
    }
  }, [])

  useEffect(() => {
    const d = dialogo.current
    if (aberto && d && !d.open) {
      if (d.showModal) d.showModal()
      else d.setAttribute('open', '') // jsdom
    }
  }, [aberto])

  function fechar() {
    const d = dialogo.current
    if (d?.open) {
      if (d.close) d.close()
      else d.removeAttribute('open')
    }
    setAberto(false)
    botao.current?.focus()
  }

  return (
    <main className="pagina">
      <header className="topo">
        <div>
          <h1 className="nome">Lote da <i>Sorte</i></h1>
          <p className="sub">Rifa · Arquitetura &amp; Urbanismo</p>
        </div>
        <div className="stat">
          <b>{vendidos?.size ?? '–'} / {TOTAL_NUMEROS}</b>vendidos
        </div>
      </header>
      {erro && (
        <p role="alert" className="aviso">
          Sem conexão. Mostrando os últimos dados; tentando de novo em instantes.
        </p>
      )}
      {resultado && (
        <p className="destaque">
          Número sorteado: <b>{resultado.numero}</b> — vendido por {resultado.vendedor}
        </p>
      )}
      <CompartilharRifa vendidos={vendidos} />
      {vendidos ? <Grade vendidos={vendidos} /> : <p className="contador" aria-busy="true">Carregando…</p>}
      <div className="rodape-publico">
        <button type="button" ref={botao} className="secundario discreto" onClick={() => setAberto(true)}>
          Ver ranking
        </button>
      </div>
      <a href="#/comissao" className="acesso-comissao">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
          <path d="M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor" />
        </svg>
        Área da comissão
      </a>
      <dialog
        ref={dialogo}
        className="modal"
        aria-labelledby="ranking-titulo"
        onClick={(e) => e.target === e.currentTarget && fechar()}
        onCancel={(e) => {
          e.preventDefault()
          fechar()
        }}
      >
        {aberto && (
          <div className="modal-corpo">
            <header className="modal-topo">
              <div>
                <h2 id="ranking-titulo">Ranking de vendedores</h2>
                <p className="modal-sub">Quem vender mais leva R$ 50</p>
              </div>
              <button type="button" className="fechar" aria-label="Fechar" onClick={fechar}>
                ×
              </button>
            </header>
            <div className="modal-ranking">
              <Ranking linhas={ranking} />
            </div>
          </div>
        )}
      </dialog>
    </main>
  )
}
