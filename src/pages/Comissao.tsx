import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { Login } from '../components/Login'
import { RegistroVenda } from '../components/RegistroVenda'
import { Vendas } from '../components/Vendas'
import { Vendedores } from '../components/Vendedores'
import { RankingComissao } from '../components/RankingComissao'
import { Sorteio } from '../components/Sorteio'
import { NumerosComissao } from '../components/NumerosComissao'

const ABAS = ['Registrar', 'Números', 'Vendas', 'Ranking', 'Vendedores', 'Sorteio'] as const

export default function Comissao(_props: { codigo?: string }) {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [aba, setAba] = useState<(typeof ABAS)[number]>('Registrar')
  const [vendedores, setVendedores] = useState<{ id: number; nome: string }[]>([])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const carregarVendedores = useCallback(
    () =>
      supabase
        .from('vendedores')
        .select('id, nome')
        .order('nome')
        .then(({ data }) => setVendedores((data as { id: number; nome: string }[] | null) ?? [])),
    [],
  )

  useEffect(() => {
    if (sessao) carregarVendedores()
  }, [sessao, carregarVendedores])

  function teclaAba(e: KeyboardEvent) {
    const i = ABAS.indexOf(aba)
    const alvo = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ABAS.length - 1 }[e.key]
    if (alvo === undefined) return
    e.preventDefault()
    const nova = ABAS[(alvo + ABAS.length) % ABAS.length]
    setAba(nova)
    document.getElementById(`aba-${nova}`)?.focus()
  }

  if (sessao === undefined) return null
  if (!sessao)
    return (
      <main className="pagina">
        <Login />
      </main>
    )

  return (
    <main className="pagina larga">
      <header className="topo">
        <div>
          <h1 className="nome">Comissão</h1>
          <p className="sub">Lote da Sorte · área restrita</p>
        </div>
        <div className="topo-acoes">
          <a href="#/" className="link-publica">← Ver página pública</a>
          <button className="secundario" onClick={() => supabase.auth.signOut()}>Sair</button>
        </div>
      </header>
      <nav className="abas" role="tablist" aria-label="Seções" onKeyDown={teclaAba}>
        {ABAS.map((a) => (
          <button
            key={a}
            id={`aba-${a}`}
            role="tab"
            aria-selected={a === aba}
            aria-controls="painel"
            tabIndex={a === aba ? 0 : -1}
            onClick={() => setAba(a)}
          >
            {a}
          </button>
        ))}
      </nav>
      <div id="painel" role="tabpanel" tabIndex={0} aria-labelledby={`aba-${aba}`}>
        {aba === 'Registrar' && <RegistroVenda vendedores={vendedores} onRegistrado={() => {}} />}
        {aba === 'Números' && <NumerosComissao />}
        {aba === 'Vendas' && <Vendas />}
        {aba === 'Ranking' && <RankingComissao />}
        {aba === 'Vendedores' && <Vendedores vendedores={vendedores} onMudou={carregarVendedores} />}
        {aba === 'Sorteio' && <Sorteio />}
      </div>
    </main>
  )
}
