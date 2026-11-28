import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { sortearIndice } from '../lib/sorteio'

type Resultado = {
  id: number
  sorteado_em: string
  vendas: { numero: number; comprador: string; vendedores: { nome: string } | null }
}
type Venda = { id: number; numero: number }

const DURACAO_MS = 2500

export function Sorteio() {
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [vendas, setVendas] = useState<Venda[]>([])
  const [pronto, setPronto] = useState(false)
  const [girando, setGirando] = useState<number | null>(null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erroCarga, setErroCarga] = useState('')
  const travado = useRef(false)
  const timer = useRef<number>(0)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase
      .from('sorteios')
      .select('id, sorteado_em, vendas(numero, comprador, vendedores(nome))')
    if (error) {
      setErroCarga('Não foi possível carregar o sorteio: ' + error.message)
      setPronto(true)
      return
    }
    setErroCarga('')
    const existente = (data as unknown as Resultado[] | null)?.[0] ?? null
    setResultado(existente)
    if (!existente) {
      const r = await supabase.from('vendas').select('id, numero').order('numero')
      setVendas((r.data as Venda[] | null) ?? [])
    }
    setPronto(true)
  }, [])

  useEffect(() => {
    carregar()
    return () => window.clearInterval(timer.current)
  }, [carregar])

  async function sortear() {
    if (travado.current) return
    if (!window.confirm('O sorteio só pode ser feito uma vez. Sortear agora?')) return
    travado.current = true
    setEnviando(true)
    window.clearInterval(timer.current)
    setErro('')
    const escolhida = vendas[sortearIndice(vendas.length)]
    // O vencedor é gravado antes da animação; a animação é só visual.
    const { error } = await supabase.from('sorteios').insert({ venda_id: escolhida.id })
    if (error && error.code !== '23505') {
      travado.current = false
      setEnviando(false)
      return setErro('Não foi possível sortear: ' + error.message)
    }
    const animar = !error && window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
    if (error) setErro('O sorteio já tinha sido feito.')
    if (!animar) return carregar()
    const t0 = Date.now()
    timer.current = window.setInterval(() => {
      if (Date.now() - t0 >= DURACAO_MS) {
        window.clearInterval(timer.current)
        setGirando(null)
        carregar()
      } else setGirando(vendas[Math.floor(Math.random() * vendas.length)].numero)
    }, 90)
  }

  if (!pronto) return null
  if (erroCarga) return <p role="alert" className="aviso">{erroCarga}</p>
  if (resultado)
    return (
      <section className="sorteio">
        {erro && <p role="alert" className="aviso">{erro}</p>}
        <p className="sorteado">
          Número sorteado: <span className="circulo"><span>{resultado.vendas.numero}</span></span>
        </p>
        <p>Comprador: {resultado.vendas.comprador}</p>
        <p>Vendedor: {resultado.vendas.vendedores?.nome}</p>
        <p>Sorteado em {new Date(resultado.sorteado_em).toLocaleString('pt-BR')}</p>
      </section>
    )
  return (
    <section className="sorteio">
      {girando !== null && <p className="girando" aria-live="off">{girando}</p>}
      {vendas.length === 0 && <p>Nenhum número vendido ainda</p>}
      {erro && <p role="alert" className="aviso">{erro}</p>}
      <button className="primario" onClick={sortear} disabled={vendas.length === 0 || girando !== null || enviando}>Sortear</button>
    </section>
  )
}
