import { posicoes } from '../lib/ranking'

type Linha = { vendedor: string; quantidade: number }

export function Ranking({ linhas }: { linhas: Linha[] }) {
  const ordenadas = [...linhas].sort((a, b) => b.quantidade - a.quantidade)
  const pos = posicoes(ordenadas.map((l) => l.quantidade))
  return (
    <table className="ranking">
      <caption>Ranking de vendedores</caption>
      <thead>
        <tr>
          <th>Pos.</th>
          <th>Vendedor</th>
          <th>Lotes</th>
        </tr>
      </thead>
      <tbody>
        {ordenadas.map((l, i) => {
          return (
            <tr key={`${l.vendedor}-${i}`}>
              <td>{pos[i]}º</td>
              <td>{l.vendedor}</td>
              <td>{l.quantidade}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
