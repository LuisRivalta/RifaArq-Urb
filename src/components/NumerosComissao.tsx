import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { TOTAL_NUMEROS } from '../lib/numeros'
import { Grade } from './Grade'
import { CompartilharRifa } from './CompartilharRifa'

export function NumerosComissao() {
  const [vendidos, setVendidos] = useState<Set<number>>(new Set())
  const [erro, setErro] = useState(false)
  const [carregando, setCarregando] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await supabase.from('numeros_vendidos').select('numero')
    setCarregando(false)
    if (error || !data) return setErro(true)
    setErro(false)
    setVendidos(new Set(data.map((x) => x.numero as number)))
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  return (
    <section>
      <div className="compartilhar">
        <span className="contador">{TOTAL_NUMEROS - vendidos.size} livres</span>
        <button type="button" className="secundario" onClick={carregar} disabled={carregando}>
          {carregando ? 'Atualizando…' : 'Atualizar'}
        </button>
        <CompartilharRifa vendidos={vendidos} />
      </div>
      {erro && <p role="alert" className="aviso">Não foi possível carregar os números.</p>}
      <Grade vendidos={vendidos} />
    </section>
  )
}
