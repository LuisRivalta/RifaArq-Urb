import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { NovaRifa } from '../components/NovaRifa'

type Rifa = { id: string; codigo: string; nome: string; total: number; papel: string; vendidos: number; encerrada: boolean }

function linkPublico(codigo: string) {
  return `${window.location.origin}${window.location.pathname}#/r/${codigo}`
}

function CopiarLink({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false)
  const id = `link-${codigo}`
  async function copiar() {
    try {
      await navigator.clipboard.writeText(linkPublico(codigo))
      setCopiado(true)
    } catch {
      // Sem permissão de área de transferência: seleciona o texto para cópia manual.
      const el = document.getElementById(id) as HTMLInputElement | null
      el?.focus()
      el?.select()
    }
  }
  return (
    <div className="topo-acoes">
      <input id={id} readOnly value={linkPublico(codigo)} aria-label="Link público" />
      <button type="button" className="secundario" onClick={copiar}>{copiado ? 'Copiado!' : 'Copiar link'}</button>
    </div>
  )
}

export default function Painel() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [rifas, setRifas] = useState<Rifa[] | null>(null)
  const [erro, setErro] = useState('')
  const [nova, setNova] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (sessao === null) window.location.hash = '#/entrar'
    if (!sessao) return
    supabase.rpc('minhas_rifas').then(({ data, error }) => {
      if (error) setErro('Não foi possível carregar suas rifas.')
      else setRifas((data as Rifa[] | null) ?? [])
    })
  }, [sessao])

  if (!sessao) return null

  return (
    <main className="pagina">
      <header className="topo">
        <div>
          <h1 className="nome">Minhas rifas</h1>
          <p className="sub">Lote da Sorte</p>
        </div>
        <div className="topo-acoes">
          <button className="secundario" onClick={() => setNova(true)}>Nova rifa</button>
          <button className="secundario" onClick={() => supabase.auth.signOut()}>Sair</button>
        </div>
      </header>
      {nova && <NovaRifa onCancelar={() => setNova(false)} />}
      {erro && <p role="alert" className="aviso">{erro}</p>}
      {rifas?.length === 0 && !nova && <p className="sub">Você ainda não tem rifas. Crie a primeira em “Nova rifa”.</p>}
      {rifas?.map((r) => (
        <section key={r.id} className="cartao form">
          <h2>{r.nome}</h2>
          <p className="sub">
            {r.papel === 'superadmin' ? <span className="selo">Superadmin</span> : <span>{r.papel === 'dono' ? 'Dono' : 'Colaborador'}</span>} · <span>{`${r.vendidos} de ${r.total} vendidos`}</span>
            {r.encerrada && ' · encerrada'}
          </p>
          <CopiarLink codigo={r.codigo} />
          <a href={`#/r/${r.codigo}/admin`} className="acesso-comissao">Administrar</a>
        </section>
      ))}
    </main>
  )
}
