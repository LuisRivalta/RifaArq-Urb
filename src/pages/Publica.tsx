import { useEffect, useRef, useState } from 'react'
import { Grade } from '../components/Grade'
import { Ranking } from '../components/Ranking'
import { CompartilharRifa } from '../components/CompartilharRifa'
import { supabase } from '../lib/supabase'
import { mesmoConjunto } from '../lib/numeros'
import { animarSorteio } from '../lib/animacaoSorteio'

type Rifa = {
  nome: string
  total: number
  vendidos: number[]
  ranking: { vendedor: string; quantidade: number }[]
  premios: { ordem: number; descricao: string; numero?: number | null; vendedor?: string | null }[]
  premios_ranking: { posicao: number; descricao: string }[]
  sorteios_anteriores?: { resetado_em: string; ordem: number; descricao: string; numero: number }[]
  encerrada?: boolean
  preco_centavos?: number | null
  data_sorteio?: string | null
  como_comprar?: string | null
}

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })

// Conta de 0 até o valor quando ele chega; parado para quem pede menos movimento.
function useContagem(alvo: number | null) {
  const [v, setV] = useState(alvo ?? 0)
  const feito = useRef(false)
  useEffect(() => {
    if (alvo == null) return
    if (feito.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return setV(alvo)
    feito.current = true
    const t0 = performance.now()
    let id = 0
    const passo = (t: number) => {
      const k = Math.min(1, (t - t0) / 900)
      setV(Math.round(alvo * (1 - Math.pow(1 - k, 4))))
      if (k < 1) id = requestAnimationFrame(passo)
    }
    id = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(id)
  }, [alvo])
  return v
}

function mostrarNumero(n: number) {
  const el = document.getElementById(`lote-${n}`)
  if (!el) return
  el.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  el.classList.remove('piscar')
  void el.offsetWidth
  el.classList.add('piscar')
}

// Selo "ao vivo": só ele re-renderiza a cada segundo, não a página inteira.
function AoVivo({ desde, erro }: { desde: number | null; erro: boolean }) {
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  if (desde == null) return null
  const s = Math.max(0, Math.round((agora - desde) / 1000))
  return (
    <p className={`ao-vivo${erro ? ' parado' : ''}`}>
      <span className="ao-vivo-ponto" aria-hidden="true" />
      {erro ? 'sem conexão' : 'ao vivo'} · atualizado {s < 5 ? 'agora' : `há ${s} s`}
    </p>
  )
}

export default function Publica({ codigo }: { codigo: string }) {
  // undefined = carregando; null = não existe
  const [rifa, setRifa] = useState<Rifa | null | undefined>(undefined)
  const [vendidos, setVendidos] = useState<Set<number> | null>(null)
  const [erro, setErro] = useState(false)
  const dialogo = useRef<HTMLDialogElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)
  const [atualizado, setAtualizado] = useState<number | null>(null)
  const [gradeAberta, setGradeAberta] = useState(false)

  // Ganhadores novos entre uma atualização e outra: quem acompanha pelo link vê cada sorteio
  // acontecer, em fila, na ordem dos prêmios. Só conta como visto depois de animado.
  const vistos = useRef<Map<number, number> | null>(null) // ordem -> número já mostrado
  const fila = useRef<Rifa['premios']>([])
  const ultima = useRef<Rifa | null>(null)
  const revelando = useRef(false)
  const animacao = useRef<AbortController | null>(null)
  useEffect(() => () => animacao.current?.abort(), [])

  function revelarNovo(r: Rifa | null) {
    if (!r) return
    const sorteados = r.premios.filter((p) => p.numero != null).sort((a, b) => a.ordem - b.ordem)
    if (!vistos.current) {
      vistos.current = new Map(sorteados.map((p) => [p.ordem, p.numero as number]))
      return
    }
    ultima.current = r
    // reset do sorteio: o prêmio que voltou a pendente sai dos vistos
    for (const o of [...vistos.current.keys()]) if (!sorteados.some((p) => p.ordem === o)) vistos.current.delete(o)
    // e o que estava na fila sai se o reset o apagou (ou se foi sorteado outro número)
    fila.current = fila.current.filter((f) => sorteados.some((p) => p.ordem === f.ordem && p.numero === f.numero))
    for (const p of sorteados)
      if (!vistos.current.has(p.ordem) && !fila.current.some((f) => f.ordem === p.ordem)) fila.current.push(p)
    if (!revelando.current) revelarProximo()
  }

  async function revelarProximo() {
    const novo = fila.current.shift()
    const r = ultima.current
    if (!novo || !r || !vistos.current) {
      revelando.current = false
      return
    }
    revelando.current = true
    const ctl = new AbortController()
    animacao.current = ctl
    setGradeAberta(true)
    await new Promise((ok) => setTimeout(ok, 200)) // espera a grade aberta ser desenhada
    if (ctl.signal.aborted) return
    const jaSairam = new Set(vistos.current.values())
    const limpar = await animarSorteio({
      candidatos: (r.vendidos ?? []).filter((n) => !jaSairam.has(n)),
      vencedor: novo.numero as number,
      celula: (n) => document.getElementById(`lote-${n}`),
      titulo: `${novo.ordem}º prêmio · ${novo.descricao}`,
      detalhe: novo.vendedor ? `Vendido por ${novo.vendedor}` : undefined,
      sinal: ctl.signal,
    })
    limpar()
    if (ctl.signal.aborted) return
    vistos.current.set(novo.ordem, novo.numero as number)
    revelarProximo()
  }

  useEffect(() => {
    let vivo = true
    async function carregar() {
      try {
        const { data, error } = await supabase.rpc('rifa_publica', { p_codigo: codigo })
        if (error) throw error
        if (!vivo) return
        const r = data as Rifa | null
        revelarNovo(r)
        setRifa(r)
        if (r) {
          const novo = new Set(r.vendidos ?? [])
          setVendidos((a) => (mesmoConjunto(a, novo) ? a : novo))
        }
        setErro(false)
        setAtualizado(Date.now())
      } catch {
        if (vivo) setErro(true)
      }
    }
    carregar()
    const id = setInterval(carregar, 15_000)
    return () => {
      vivo = false
      clearInterval(id)
    }
  }, [codigo])

  useEffect(() => {
    if (!rifa?.nome) return
    const anterior = document.title
    document.title = rifa.nome
    return () => {
      document.title = anterior
    }
  }, [rifa?.nome])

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

  const livres = rifa && vendidos ? Array.from({ length: rifa.total }, (_, i) => i + 1).filter((n) => !vendidos.has(n)) : null
  const faltam = useContagem(livres ? livres.length : null)
  const [todosLivres, setTodosLivres] = useState(false)
  const MOSTRAR = todosLivres ? Infinity : 12

  if (rifa === null)
    return (
      <main className="pagina">
        <h1 className="nome">Rifa não encontrada</h1>
        <p className="sub">Confira o link com quem te enviou.</p>
        <a href="#/entrar" className="acesso-comissao">Entrar para criar ou administrar rifas</a>
      </main>
    )

  const premios = [...(rifa?.premios ?? [])].sort((a, b) => a.ordem - b.ordem)
  const premiosRanking = rifa?.premios_ranking ?? []
  const primeiro = premiosRanking.find((p) => p.posicao === 1)
  const fechada = !!rifa && (rifa.encerrada || livres?.length === 0)
  const sorteioPendente = premios.some((p) => p.numero == null)
  // Resultado apagado pelo último reset (o banco guarda tudo; aqui só o mais recente).
  const anteriores = rifa?.sorteios_anteriores ?? []
  const ultimoReset = anteriores.filter((h) => h.resetado_em === anteriores[0]?.resetado_em)

  return (
    <main className="pagina publica">
      <header className="publica-topo">
        <h1 className="nome">{rifa?.nome ?? 'Carregando…'}</h1>
        <p className="sub">Lote da Sorte</p>
        {rifa && <AoVivo desde={atualizado} erro={erro} />}
        {rifa && (rifa.preco_centavos != null || rifa.data_sorteio) && (
          <p className="info-rifa">
            {rifa.preco_centavos != null && (
              <span>
                <b>{reais(rifa.preco_centavos)}</b> o número
              </span>
            )}
            {rifa.data_sorteio && (
              <span>
                Sorteio em <b>{dataBR(rifa.data_sorteio)}</b>
              </span>
            )}
          </p>
        )}
      </header>
      {rifa && livres && (
        <section className="faltam" aria-label="Números livres">
          {livres.length > 0 ? (
            <>
              <p className="faltam-total">
                <b aria-hidden="true">{faltam}</b>
                <span>
                  {livres.length === 1 ? 'número livre' : 'números livres'}
                  <small>{vendidos!.size} / {rifa.total} vendidos</small>
                </span>
              </p>
              <ul className="livres" aria-label="Alguns números livres">
                {livres.slice(0, MOSTRAR).map((n, i) => (
                  <li key={n} style={{ animationDelay: `${300 + i * 45}ms` }}>
                    <button type="button" onClick={() => mostrarNumero(n)} aria-label={`Mostrar o número ${n} na grade`}>
                      {n}
                    </button>
                  </li>
                ))}
                {livres.length > MOSTRAR && (
                  <li className="livres-mais">
                    <button type="button" onClick={() => setTodosLivres(true)} aria-label={`Ver mais ${livres.length - MOSTRAR} números livres`}>
                      +{livres.length - MOSTRAR}
                    </button>
                  </li>
                )}
              </ul>
            </>
          ) : (
            <p className="faltam-total esgotado">
              <b>Esgotada</b>
              <span>
                todos os {rifa.total} números vendidos
              </span>
            </p>
          )}
        </section>
      )}
      {rifa?.como_comprar && !fechada && (
        <section className="como-comprar" aria-labelledby="como-comprar-titulo">
          <h2 id="como-comprar-titulo">Como comprar</h2>
          <p>{rifa.como_comprar}</p>
        </section>
      )}
      {rifa && fechada && sorteioPendente && premios.length > 0 && (
        <p className="sorteio-ao-vivo">
          <b>O sorteio aparece aqui ao vivo.</b> Deixe esta página aberta
          {rifa.data_sorteio ? ` no dia ${dataBR(rifa.data_sorteio)}` : ''} para ver o número sair.
        </p>
      )}
      {erro && (
        <p role="alert" className="aviso">
          Sem conexão. Mostrando os últimos dados; tentando de novo em instantes.
        </p>
      )}
      {premios.length > 0 && (
        <section aria-labelledby="premios-titulo" className="premios">
          <h2 id="premios-titulo">Prêmios</h2>
          <ol>
            {premios.map((p) => (
              <li key={p.ordem}>
                <b>{p.ordem}º</b> {p.descricao}
                {p.numero != null && (
                  <span className="premio">Nº {p.numero}{p.vendedor ? ` · vendido por ${p.vendedor}` : ''}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      {ultimoReset.length > 0 && (
        <p className="vazio-texto sorteio-anterior">
          Sorteio refeito em {new Date(ultimoReset[0].resetado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}; resultado
          anterior: {ultimoReset.map((h) => `${h.ordem}º ${h.descricao}: nº ${h.numero}`).join(' · ')}
        </p>
      )}
      {rifa && (
        <section className="ranking-inline" aria-labelledby="ranking-inline-titulo">
          <h2 id="ranking-inline-titulo">Ranking de vendedores</h2>
          {primeiro && <p className="modal-sub">Quem vender mais leva {primeiro.descricao}</p>}
          <Ranking linhas={rifa.ranking ?? []} premios={premiosRanking} soPodio />
          {(rifa.ranking ?? []).length > 3 && (
            <button type="button" ref={botao} className="secundario ranking-completo" onClick={() => setAberto(true)}>
              Ver ranking completo
            </button>
          )}
        </section>
      )}
      {rifa && <CompartilharRifa nome={rifa.nome} total={rifa.total} vendidos={vendidos} />}
      {rifa && vendidos ? (
        fechada ? (
          <details className="grade-recolhida" open={gradeAberta} onToggle={(e) => setGradeAberta(e.currentTarget.open)}>
            <summary>Ver todos os {rifa.total} números</summary>
            <Grade vendidos={vendidos} total={rifa.total} contador={false} />
          </details>
        ) : (
          <Grade vendidos={vendidos} total={rifa.total} contador={false} />
        )
      ) : (
        <p className="contador" aria-busy="true">Carregando…</p>
      )}

      <section className="crie-rifa" aria-labelledby="crie-rifa-titulo">
        <h2 id="crie-rifa-titulo">Vai fazer uma rifa?</h2>
        <p>Venda por vendedor, ranking, comprovante do Pix e sorteio ao vivo num link só. É grátis.</p>
        <a href="#/entrar" className="crie-rifa-botao">Criar minha rifa</a>
      </section>
      <a href={`#/r/${codigo}/admin`} className="acesso-comissao">
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" focusable="false">
          <path d="M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor" />
        </svg>
        Área do organizador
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
        {aberto && rifa && (
          <div className="modal-corpo">
            <header className="modal-topo">
              <div>
                <h2 id="ranking-titulo">Ranking de vendedores</h2>
                {primeiro && <p className="modal-sub">Quem vender mais leva {primeiro.descricao}</p>}
              </div>
              <button type="button" className="fechar" aria-label="Fechar" onClick={fechar}>
                ×
              </button>
            </header>
            <div className="modal-ranking">
              <Ranking linhas={rifa.ranking ?? []} premios={premiosRanking} />
            </div>
          </div>
        )}
      </dialog>
    </main>
  )
}
