import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { buscarTodas } from '../lib/buscarTodas'
import { mesmoConjunto } from '../lib/numeros'
import { Grade } from './Grade'
import { CompartilharRifa } from './CompartilharRifa'

export function NumerosComissao({ rifaId, nome, total }: { rifaId: string; nome: string; total: number }) {
  const [vendidos, setVendidos] = useState<Set<number> | null>(null)
  const [erro, setErro] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const vivo = useRef(true)

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await buscarTodas((de, ate) =>
      supabase.from('vendas').select('numero').eq('rifa_id', rifaId).order('numero').range(de, ate),
    )
    if (!vivo.current) return
    setCarregando(false)
    if (error || !data) return setErro(true) // mantém os últimos dados válidos
    setErro(false)
    const novo = new Set(data.map((x) => x.numero as number))
    setVendidos((a) => (mesmoConjunto(a, novo) ? a : novo))
  }, [rifaId])

  useEffect(() => {
    vivo.current = true
    carregar()
    return () => {
      vivo.current = false
    }
  }, [carregar])

  return (
    <section>
      <div className="compartilhar">
        {vendidos && <span className="contador">{total - vendidos.size} livres</span>}
        <button type="button" className="secundario" onClick={carregar} disabled={carregando}>
          {carregando ? 'Atualizando…' : 'Atualizar'}
        </button>
        <CompartilharRifa nome={nome} total={total} vendidos={vendidos} />
      </div>
      {erro && <p role="alert" className="aviso">Não foi possível carregar os números.</p>}
      {vendidos ? <Grade vendidos={vendidos} total={total} /> : !erro && <p className="contador">Carregando…</p>}
    </section>
  )
}
