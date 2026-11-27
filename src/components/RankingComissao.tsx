import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { posicoes } from '../lib/ranking'

type Venda = { id: number; numero: number; pagamento: 'pix' | 'dinheiro'; vendedor_id: number }
type Linha = { nome: string; total: number; pix: number; dinheiro: number }

export function RankingComissao() {
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const [v, s] = await Promise.all([
      supabase.from('vendas').select('id, numero, pagamento, vendedor_id'),
      supabase.from('vendedores').select('id, nome'),
    ])
    const falha = v.error ?? s.error
    if (falha) return setErro(falha.message)
    setErro('')
    const por = new Map<number, Linha>()
    for (const x of (s.data as { id: number; nome: string }[] | null) ?? [])
      por.set(x.id, { nome: x.nome, total: 0, pix: 0, dinheiro: 0 })
    for (const x of (v.data as Venda[] | null) ?? []) {
      const l = por.get(x.vendedor_id)
      if (!l) continue
      l.total++
      l[x.pagamento]++
    }
    setLinhas([...por.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR')))
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const total = linhas?.reduce((t, l) => t + l.total, 0) ?? 0
  const pos = posicoes(linhas?.map((l) => l.total) ?? [])

  return (
    <section>
      <div className="ranking-topo">
        <p className="vazio-texto">
          Números vendidos: <b>{total}</b>
        </p>
        <button className="secundario" onClick={carregar}>Atualizar</button>
      </div>
      {erro && (
        <p role="alert" className="aviso">
          {erro}
        </p>
      )}
      {!linhas && !erro && <p className="vazio-texto">Carregando…</p>}
      {linhas && total === 0 && <p className="vazio-texto">Nenhuma venda registrada ainda</p>}
      {linhas && total > 0 && (
        <div className="tabela cartoes">
          <table>
            <caption className="so-leitor">Ranking de vendas por vendedor</caption>
            <thead>
              <tr>
                <th>Pos.</th>
                <th>Vendedor</th>
                <th>Total</th>
                <th>Pix</th>
                <th>Dinheiro</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={l.nome + i} className={pos[i] === 1 ? 'lider' : undefined}>
                  <td data-rotulo="Pos.">{pos[i]}º</td>
                  <td data-rotulo="Vendedor">
                    <span>
                      {l.nome}
                      {pos[i] === 1 && <span className="premio">Prêmio R$ 50</span>}
                    </span>
                  </td>
                  <td data-rotulo="Total">{l.total}</td>
                  <td data-rotulo="Pix">{l.pix}</td>
                  <td data-rotulo="Dinheiro">{l.dinheiro}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
