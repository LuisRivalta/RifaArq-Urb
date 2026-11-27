import { useEffect, useState } from 'react'
import { Grade } from '../components/Grade'
import { Ranking } from '../components/Ranking'
import { supabase } from '../lib/supabase'
import { TOTAL_NUMEROS } from '../lib/numeros'

type Resultado = { numero: number; vendedor: string }

export default function Publica() {
  const [vendidos, setVendidos] = useState<Set<number>>(new Set())
  const [ranking, setRanking] = useState<{ vendedor: string; quantidade: number }[]>([])
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    let vivo = true
    async function carregar() {
      try {
        const [n, r, s] = await Promise.all([
          supabase.from('numeros_vendidos').select('numero'),
          supabase.from('ranking').select('vendedor, quantidade'),
          supabase.from('resultado').select('numero, vendedor').limit(1),
        ])
        if (n.error || r.error || s.error) throw new Error('falha')
        if (!vivo) return
        setVendidos(new Set(n.data.map((x) => x.numero as number)))
        setRanking(r.data as { vendedor: string; quantidade: number }[])
        setResultado((s.data[0] as Resultado | undefined) ?? null)
        setErro(false)
      } catch {
        if (vivo) setErro(true)
      }
    }
    carregar()
    const id = setInterval(carregar, 30_000)
    return () => {
      vivo = false
      clearInterval(id)
    }
  }, [])

  return (
    <main className="pagina">
      <header className="topo">
        <div>
          <h1 className="nome">Lote da <i>Sorte</i></h1>
          <p className="sub">Rifa · Arquitetura &amp; Urbanismo</p>
        </div>
        <div className="stat">
          <b>{vendidos.size} / {TOTAL_NUMEROS}</b>vendidos
        </div>
      </header>
      {erro && (
        <p role="alert" className="aviso">
          Sem conexão. Mostrando os últimos dados; tentando de novo em instantes.
        </p>
      )}
      {resultado && (
        <p className="destaque">
          Número sorteado: <b>{resultado.numero}</b> — vendido por {resultado.vendedor}
        </p>
      )}
      <div className="conteudo">
        <Grade vendidos={vendidos} />
        <Ranking linhas={ranking} />
      </div>
    </main>
  )
}
