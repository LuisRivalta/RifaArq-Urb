import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { Login } from '../components/Login'
import { RegistroVenda } from '../components/RegistroVenda'
import { Vendas } from '../components/Vendas'
import { Vendedores } from '../components/Vendedores'
import { Sorteio } from '../components/Sorteio'

const ABAS = ['Registrar', 'Vendas', 'Vendedores', 'Sorteio'] as const

export default function Comissao() {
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
        <button className="secundario" onClick={() => supabase.auth.signOut()}>Sair</button>
      </header>
      <nav className="abas" role="tablist" aria-label="Seções">
        {ABAS.map((a) => (
          <button key={a} role="tab" aria-selected={a === aba} onClick={() => setAba(a)}>
            {a}
          </button>
        ))}
      </nav>
      {aba === 'Registrar' && <RegistroVenda vendedores={vendedores} onRegistrado={() => {}} />}
      {aba === 'Vendas' && <Vendas />}
      {aba === 'Vendedores' && <Vendedores vendedores={vendedores} onMudou={carregarVendedores} />}
      {aba === 'Sorteio' && <Sorteio />}
    </main>
  )
}
