import { posicoes } from '../lib/ranking'

type Linha = { vendedor: string; quantidade: number }

const iniciais = (nome: string) =>
  nome.trim().split(/\s+/).map((p) => Array.from(p)[0]).slice(0, 2).join('').toUpperCase()

const numeros = (n: number) => `${n} ${n === 1 ? 'número' : 'números'}`

const Coroa = () => (
  <svg className="podio-coroa" viewBox="0 0 24 16" width="28" height="18" aria-hidden="true" focusable="false">
    <path d="M2 14h20L20 4l-5 5-3-7-3 7-5-5z" fill="currentColor" />
  </svg>
)

export function Ranking({
  linhas,
  premios = [],
  soPodio = false,
}: {
  linhas: Linha[]
  premios?: { posicao: number; descricao: string }[]
  soPodio?: boolean
}) {
  const premio = (p: number) => premios.find((x) => x.posicao === p)?.descricao
  const comVendas = linhas.filter((l) => l.quantidade > 0)
  if (comVendas.length === 0)
    return <p className="ranking-vazio">Ainda não há vendas. O primeiro a vender assume a liderança!</p>

  const ordenadas = [...comVendas].sort((a, b) => b.quantidade - a.quantidade)
  const pos = posicoes(ordenadas.map((l) => l.quantidade))
  const lider = ordenadas[0].quantidade || 1
  const itens = ordenadas.map((l, i) => ({ ...l, pos: pos[i] }))
  const degraus = [1, 2, 3]
    .map((p) => ({ p, membros: itens.filter((x) => x.pos === p) }))
    .filter((d) => d.membros.length > 0)
  const resto = itens.filter((x) => x.pos > 3)
  const ordemVisual: Record<number, number> = { 2: 1, 1: 2, 3: 3 }

  return (
    <div className="ranking">
      <h3 className="sr-only">Pódio</h3>
      <ol className="podio">
        {degraus.map(({ p, membros }, k) => (
          <li
            key={p}
            className={`podio-degrau podio-${p}`}
            style={{ order: ordemVisual[p], animationDelay: `${k * 90}ms` }}
            data-testid={`podio-${p}`}
          >
            <span className="sr-only">
              {p}º lugar, {membros.map((m) => m.vendedor).join(' e ')}, {numeros(membros[0].quantidade)}
              {premio(p) ? `, prêmio: ${premio(p)}` : ''}
            </span>
            <div aria-hidden="true" className="podio-conteudo">
              {p === 1 && <Coroa />}
              <div className={`podio-avatares${membros.length > 2 ? ' lotado' : ''}`}>
                {(membros.length > 2 ? membros.slice(0, 2) : membros).map((m, j) => (
                  <span key={`${j}-${m.vendedor}`} className="avatar">{iniciais(m.vendedor)}</span>
                ))}
                {membros.length > 2 && <span className="avatar avatar-mais">+{membros.length - 2}</span>}
              </div>
              <span className="podio-nome">{membros.map((m) => m.vendedor).join(', ')}</span>
              <span className="podio-qtd">{numeros(membros[0].quantidade)}</span>
              {premio(p) && <span className="podio-premio">Prêmio: {premio(p)}</span>}
              <span className="podio-base">{p}º</span>
            </div>
          </li>
        ))}
      </ol>
      {!soPodio && resto.length > 0 && (
        <>
          <h3 className="sr-only">Demais colocados</h3>
          <ol className="ranking-lista">
            {resto.map((l, i) => (
              <li key={`${l.vendedor}-${i}`} className="ranking-linha">
                <span className="ranking-pos">{l.pos}º</span>
                <span className="avatar" aria-hidden="true">{iniciais(l.vendedor)}</span>
                <span className="ranking-nome">{l.vendedor}</span>
                <span className="ranking-qtd">
                  {numeros(l.quantidade)}
                  {premio(l.pos) && <span className="premio">{premio(l.pos)}</span>}
                </span>
                <span className="ranking-barra" aria-hidden="true">
                  <span
                    data-testid="barra"
                    style={{ width: `${Math.round((l.quantidade / lider) * 100)}%`, animationDelay: `${300 + i * 60}ms` }}
                  />
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
