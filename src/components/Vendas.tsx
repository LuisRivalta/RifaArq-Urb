import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { buscarTodas } from '../lib/buscarTodas'

type Venda = {
  id: number
  numero: number
  comprador: string
  pagamento: 'pix' | 'dinheiro'
  comprovante_path: string | null
  vendedor_id: number
  vendedores: { nome: string } | null
}

export function Vendas({ rifaId, encerrada }: { rifaId: string; encerrada?: boolean }) {
  const [vendas, setVendas] = useState<Venda[] | null>(null)
  const [vendedores, setVendedores] = useState<{ id: number; nome: string }[]>([])
  const [filtro, setFiltro] = useState('')
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const [{ data, error }, vs] = await Promise.all([
      buscarTodas((de, ate) =>
        supabase
          .from('vendas')
          .select('id, numero, comprador, pagamento, comprovante_path, vendedor_id, vendedores(nome)')
          .eq('rifa_id', rifaId)
          .order('numero')
          .range(de, ate),
      ),
      supabase.from('vendedores').select('id, nome').eq('rifa_id', rifaId).order('nome'),
    ])
    if (error) setErro('Não foi possível carregar as vendas: ' + error.message)
    else if (vs.error) setErro('Não foi possível carregar os vendedores: ' + vs.error.message)
    else setErro('')
    if (!error) setVendas((data as unknown as Venda[]) ?? [])
    if (!vs.error) setVendedores((vs.data as { id: number; nome: string }[] | null) ?? [])
  }, [rifaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function ver(path: string) {
    const { data, error } = await supabase.storage.from('comprovantes').createSignedUrl(path, 60)
    if (error || !data) return setErro(error?.message ?? 'Não foi possível abrir o comprovante')
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function trocarVendedor(v: Venda, id: number) {
    const nome = vendedores.find((x) => x.id === id)?.nome
    if (!confirm(`Passar o número ${v.numero} de ${v.vendedores?.nome} para ${nome}?`)) return
    const { error } = await supabase.rpc('trocar_vendedor_venda', { p_venda: v.id, p_vendedor_id: id })
    if (error) return setErro(error.message)
    setErro('')
    carregar()
  }

  async function desfazer(v: Venda) {
    if (!confirm(`Desfazer a venda do número ${v.numero}?`)) return
    const { data, error } = await supabase.rpc('desfazer_venda', { p_venda: v.id })
    if (error) return setErro(error.message)
    setErro('')
    // a função só devolve o caminho quando nenhuma outra venda usa o mesmo arquivo
    if (data) await supabase.storage.from('comprovantes').remove([data as string])
    carregar()
  }

  const q = filtro.trim().toLowerCase()
  const lista = !vendas
    ? []
    : q
    ? vendas.filter((v) =>
        [String(v.numero), v.vendedores?.nome ?? '', v.comprador].some((t) =>
          t.toLowerCase().includes(q),
        ),
      )
    : vendas

  return (
    <section>
      <label>
        Filtrar
        <input value={filtro} onChange={(e) => setFiltro(e.target.value)} />
      </label>
      {encerrada && <p role="status" className="aviso">Rifa encerrada: o sorteio já começou e as vendas não podem ser desfeitas.</p>}
      {erro && (
        <p role="alert" className="aviso">
          {erro}
        </p>
      )}
      {!vendas && !erro && <p className="vazio-texto">Carregando…</p>}
      {vendas?.length === 0 && <p className="vazio-texto">Nenhuma venda registrada ainda</p>}
      {vendas && vendas.length > 0 && lista.length === 0 && <p className="vazio-texto">Nenhuma venda encontrada</p>}
      {lista.length > 0 && (
      <div className="tabela cartoes">
      <table>
        <thead>
          <tr>
            <th>Nº</th>
            <th>Vendedor</th>
            <th>Comprador</th>
            <th>Comprovante</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {lista.map((v) => (
            <tr key={v.id}>
              <td data-rotulo="Nº">{v.numero}</td>
              <td data-rotulo="Vendedor">
                {vendedores.length > 1 ? (
                  <select
                    aria-label={`Vendedor do número ${v.numero}`}
                    value={v.vendedor_id}
                    onChange={(e) => trocarVendedor(v, Number(e.target.value))}
                  >
                    {vendedores.map((x) => (
                      <option key={x.id} value={x.id}>{x.nome}</option>
                    ))}
                  </select>
                ) : (
                  v.vendedores?.nome
                )}
              </td>
              <td data-rotulo="Comprador">{v.comprador}</td>
              <td data-rotulo="Comprovante">
                {v.pagamento === 'pix' && v.comprovante_path ? (
                  <button className="secundario" onClick={() => ver(v.comprovante_path!)}>Ver comprovante</button>
                ) : (
                  'Dinheiro'
                )}
              </td>
              <td>
                <button className="secundario" onClick={() => desfazer(v)} disabled={encerrada}>Desfazer</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      )}
    </section>
  )
}
