import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { TOTAL_NUMEROS, mesmoConjunto } from '../lib/numeros'
import { Grade } from './Grade'
import { CompartilharRifa } from './CompartilharRifa'

export function NumerosComissao() {
  const [vendidos, setVendidos] = useState<Set<number> | null>(null)
  const [erro, setErro] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const vivo = useRef(true)

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await supabase.from('numeros_vendidos').select('numero')
    if (!vivo.current) return
    setCarregando(false)
    if (error || !data) return setErro(true) // mantém os últimos dados válidos
    setErro(false)
    const novo = new Set(data.map((x) => x.numero as number))
    setVendidos((a) => (mesmoConjunto(a, novo) ? a : novo))
  }, [])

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
        {vendidos && <span className="contador">{TOTAL_NUMEROS - vendidos.size} livres</span>}
        <button type="button" className="secundario" onClick={carregar} disabled={carregando}>
          {carregando ? 'Atualizando…' : 'Atualizar'}
        </button>
        <CompartilharRifa nome="Lote da Sorte" total={TOTAL_NUMEROS} vendidos={vendidos} />
      </div>
      {erro && <p role="alert" className="aviso">Não foi possível carregar os números.</p>}
      {vendidos ? <Grade vendidos={vendidos} total={TOTAL_NUMEROS} /> : !erro && <p className="contador">Carregando…</p>}
    </section>
  )
}
