import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { buscarTodas } from '../lib/buscarTodas'
import { posicoes } from '../lib/ranking'

type Venda = { id: number; numero: number; pagamento: 'pix' | 'dinheiro'; vendedor_id: number }
type Linha = { nome: string; total: number; pix: number; dinheiro: number }

export function RankingComissao({ rifaId }: { rifaId: string }) {
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [erro, setErro] = useState('')
  const [premios, setPremios] = useState<Map<number, string>>(new Map())

  const carregar = useCallback(async () => {
    const [v, s, p] = await Promise.all([
      buscarTodas((de, ate) =>
        supabase.from('vendas').select('id, numero, pagamento, vendedor_id').eq('rifa_id', rifaId).order('numero').range(de, ate),
      ),
      supabase.from('vendedores').select('id, nome').eq('rifa_id', rifaId),
      supabase.from('premios_ranking').select('posicao, descricao').eq('rifa_id', rifaId),
    ])
    const falha = v.error ?? s.error ?? p.error
    if (falha) return setErro(falha.message)
    setErro('')
    setPremios(new Map(((p.data as { posicao: number; descricao: string }[] | null) ?? []).map((x) => [x.posicao, x.descricao])))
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
  }, [rifaId])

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
              {linhas.map((l, i) => {
                // quem não vendeu nada não tem posição nem prêmio
                const premio = l.total > 0 ? premios.get(pos[i]) : undefined
                return (
                <tr key={l.nome + i} className={premio ? 'lider' : undefined}>
                  <td data-rotulo="Pos.">{l.total > 0 ? `${pos[i]}º` : '—'}</td>
                  <td data-rotulo="Vendedor">
                    <span>
                      {l.nome}
                      {premio && <span className="premio">Prêmio {premio}</span>}
                    </span>
                  </td>
                  <td data-rotulo="Total">{l.total}</td>
                  <td data-rotulo="Pix">{l.pix}</td>
                  <td data-rotulo="Dinheiro">{l.dinheiro}</td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
