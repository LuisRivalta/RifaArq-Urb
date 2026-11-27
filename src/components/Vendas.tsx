import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type Venda = {
  id: number
  numero: number
  comprador: string
  pagamento: 'pix' | 'dinheiro'
  comprovante_path: string | null
  vendedores: { nome: string } | null
}

export function Vendas() {
  const [vendas, setVendas] = useState<Venda[]>([])
  const [filtro, setFiltro] = useState('')
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from('vendas')
      .select('id, numero, comprador, pagamento, comprovante_path, vendedores(nome)')
      .order('numero')
    if (error) setErro(error.message)
    else setVendas((data as unknown as Venda[]) ?? [])
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function ver(path: string) {
    const { data, error } = await supabase.storage.from('comprovantes').createSignedUrl(path, 60)
    if (error || !data) return setErro(error?.message ?? 'Não foi possível abrir o comprovante')
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
  }

  async function desfazer(v: Venda) {
    if (!confirm(`Desfazer a venda do número ${v.numero}?`)) return
    const { error } = await supabase.from('vendas').delete().eq('id', v.id)
    if (error) {
      setErro(
        error.code === '23503' ? 'Esse número foi sorteado e não pode ser desfeito' : error.message,
      )
      return
    }
    setErro('')
    // vários números de uma compra dividem o mesmo arquivo: só apaga se ninguém mais usa
    if (v.comprovante_path) {
      const { count } = await supabase
        .from('vendas')
        .select('id', { count: 'exact', head: true })
        .eq('comprovante_path', v.comprovante_path)
      if (count === 0) await supabase.storage.from('comprovantes').remove([v.comprovante_path])
    }
    carregar()
  }

  const q = filtro.trim().toLowerCase()
  const lista = q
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
      {erro && (
        <p role="alert" className="aviso">
          {erro}
        </p>
      )}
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
              <td data-rotulo="Vendedor">{v.vendedores?.nome}</td>
              <td data-rotulo="Comprador">{v.comprador}</td>
              <td data-rotulo="Comprovante">
                {v.pagamento === 'pix' && v.comprovante_path ? (
                  <button className="secundario" onClick={() => ver(v.comprovante_path!)}>Ver comprovante</button>
                ) : (
                  'Dinheiro'
                )}
              </td>
              <td>
                <button className="secundario" onClick={() => desfazer(v)}>Desfazer</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </section>
  )
}
