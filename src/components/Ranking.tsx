type Linha = { vendedor: string; quantidade: number }

export function Ranking({ linhas }: { linhas: Linha[] }) {
  const ordenadas = [...linhas].sort((a, b) => b.quantidade - a.quantidade)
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
          // empate: posição do primeiro com a mesma quantidade
          const pos = ordenadas.findIndex((o) => o.quantidade === l.quantidade) + 1
          return (
            <tr key={`${l.vendedor}-${i}`}>
              <td>{pos}º</td>
              <td>{l.vendedor}</td>
              <td>{l.quantidade}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
