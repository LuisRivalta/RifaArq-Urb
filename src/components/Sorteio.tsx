import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { animarSorteio } from '../lib/animacaoSorteio'

type Premio = { id: number; ordem: number; descricao: string }
type Ganhador = { premio_id: number; vendas: { numero: number; comprador: string; vendedores: { nome: string } | null } }
type Resultado = { premio: string; ordem: number; numero: number; vendedor: string | null; comprador: string }

type Props = { rifaId: string; dono: boolean; onSorteou?: () => void }

export function Sorteio({ rifaId, dono, onSorteou }: Props) {
  const [premios, setPremios] = useState<Premio[]>([])
  const [ganhadores, setGanhadores] = useState<Map<number, Ganhador['vendas']>>(new Map())
  const [numeros, setNumeros] = useState<number[]>([])
  const [pronto, setPronto] = useState(false)
  const [girando, setGirando] = useState<number[] | null>(null)
  const [ultimo, setUltimo] = useState<Resultado | null>(null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erroCarga, setErroCarga] = useState('')
  const travado = useRef(false)

  const carregar = useCallback(async () => {
    const [p, s, v] = await Promise.all([
      supabase.from('premios').select('id, ordem, descricao').eq('rifa_id', rifaId).order('ordem'),
      supabase.from('sorteios').select('premio_id, vendas(numero, comprador, vendedores(nome))').eq('rifa_id', rifaId),
      supabase.from('vendas').select('numero').eq('rifa_id', rifaId),
    ])
    const falha = p.error ?? s.error ?? v.error
    if (falha) {
      setErroCarga('Não foi possível carregar o sorteio: ' + falha.message)
      setPronto(true)
      return
    }
    setErroCarga('')
    setPremios((p.data as Premio[] | null) ?? [])
    setGanhadores(new Map(((s.data as unknown as Ganhador[] | null) ?? []).map((g) => [g.premio_id, g.vendas])))
    setNumeros(((v.data as { numero: number }[] | null) ?? []).map((x) => x.numero))
    setPronto(true)
  }, [rifaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  const proximo = premios.find((p) => !ganhadores.has(p.id))
  const jaSaiu = new Set([...ganhadores.values()].map((g) => g.numero))
  const restantes = numeros.filter((n) => !jaSaiu.has(n))

  async function sortear() {
    if (travado.current || !proximo) return
    if (
      !window.confirm(
        `Sortear o ${proximo.ordem}º prêmio (${proximo.descricao})? O resultado é definitivo e as vendas ficam encerradas.`,
      )
    )
      return
    travado.current = true
    setEnviando(true)
    setErro('')
    setUltimo(null)
    // O vencedor é escolhido e gravado no banco antes da animação; a animação é só visual.
    const { data, error } = await supabase.rpc('sortear_proximo', { p_rifa: rifaId })
    const fim = () => {
      travado.current = false
      setEnviando(false)
      carregar()
      onSorteou?.()
    }
    if (error) {
      setErro(error.message)
      return fim()
    }
    const r = data as Resultado
    if (restantes.length === 0) {
      setUltimo(r)
      return fim()
    }
    // a grade com os concorrentes aparece e se apaga até sobrar o vencedor
    const candidatos = [...restantes].sort((a, b) => a - b)
    setGirando(candidatos)
    await new Promise((ok) => requestAnimationFrame(() => ok(null)))
    await animarSorteio({
      candidatos,
      vencedor: r.numero,
      celula: (n) => document.getElementById(`sorteio-${n}`),
      titulo: `${r.ordem}º prêmio · ${r.premio}`,
      detalhe: [r.comprador && `Comprador: ${r.comprador}`, r.vendedor && `Vendedor: ${r.vendedor}`].filter(Boolean).join(' · '),
    })
    setGirando(null)
    setUltimo(r)
    fim()
  }

  if (!pronto) return null
  if (erroCarga) return <p role="alert" className="aviso">{erroCarga}</p>
  if (premios.length === 0)
    return (
      <p className="vazio-texto">
        {dono ? 'Cadastre os prêmios nas Configurações' : 'O dono ainda não cadastrou os prêmios'}
      </p>
    )
  return (
    <section className="sorteio">
      <ol className="lista" aria-label="Prêmios">
        {premios.map((p) => {
          const g = ganhadores.get(p.id)
          return (
            <li key={p.id}>
              <b>{p.ordem}º · {p.descricao}</b>
              {' — '}
              {g ? `Número ${g.numero} · Comprador: ${g.comprador} · Vendedor: ${g.vendedores?.nome ?? '—'}` : 'Aguardando sorteio'}
            </li>
          )
        })}
      </ol>
      {girando && (
        <ol className="grade" aria-hidden="true">
          {girando.map((n) => (
            <li key={n} id={`sorteio-${n}`} className="lote vendido">
              {n}
            </li>
          ))}
        </ol>
      )}
      {ultimo && (
        <div role="status">
          <p className="sorteado">
            {ultimo.ordem}º prêmio ({ultimo.premio}): <span className="circulo"><span>{ultimo.numero}</span></span>
          </p>
          <p>Comprador: {ultimo.comprador}</p>
          <p>Vendedor: {ultimo.vendedor}</p>
        </div>
      )}
      {numeros.length === 0 && <p>Nenhum número vendido ainda</p>}
      {numeros.length > 0 && proximo && restantes.length === 0 && <p>Não há mais números para sortear</p>}
      {erro && <p role="alert" className="aviso">{erro}</p>}
      {proximo && (
        <button className="primario" onClick={sortear} disabled={restantes.length === 0 || girando !== null || enviando}>
          Sortear próximo prêmio
        </button>
      )}
    </section>
  )
}
