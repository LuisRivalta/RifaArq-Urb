import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { NovaRifa } from '../components/NovaRifa'

type Rifa = { id: string; codigo: string; nome: string; total: number; papel: string; vendidos: number; encerrada: boolean }

function linkPublico(codigo: string) {
  return `${window.location.origin}${window.location.pathname}#/r/${codigo}`
}

function Compartilhar({ r, onCopiado }: { r: Rifa; onCopiado: (id: string) => void }) {
  async function compartilhar() {
    const url = linkPublico(r.codigo)
    try {
      if (typeof navigator.share === 'function') await navigator.share({ title: r.nome, text: `Confira a rifa ${r.nome}`, url })
      else {
        await navigator.clipboard.writeText(url)
        onCopiado(r.id)
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return // usuário cancelou
      window.prompt('Copie o link da rifa:', url)
    }
  }
  return (
    <button type="button" className="rifa-card-share" aria-label={`Compartilhar link da rifa ${r.nome}`} onClick={compartilhar}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
        <path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" />
      </svg>
    </button>
  )
}

export default function Painel() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [rifas, setRifas] = useState<Rifa[] | null>(null)
  const [erro, setErro] = useState('')
  const [nova, setNova] = useState(false)
  const [copiado, setCopiado] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (sessao === null) window.location.hash = '#/entrar'
    if (!sessao) return
    // convites guardados depois do login também valem (falha aqui não impede listar as rifas)
    Promise.resolve(supabase.rpc('aceitar_convites'))
      .catch(() => {})
      .then(() => supabase.rpc('minhas_rifas'))
      .then(({ data, error }) => {
        if (error) setErro('Não foi possível carregar suas rifas.')
        else setRifas((data as Rifa[] | null) ?? [])
      })
  }, [sessao])

  useEffect(() => {
    if (!copiado) return
    const t = setTimeout(() => setCopiado(''), 2500)
    return () => clearTimeout(t)
  }, [copiado])

  if (!sessao) return null

  return (
    <main className="pagina">
      <header className="topo">
        <div>
          <h1 className="nome">Minhas rifas</h1>
          <p className="sub">Lote da Sorte</p>
        </div>
        <div className="topo-acoes">
          <button className="primario" onClick={() => setNova(true)}>Nova rifa</button>
          <button className="sair" onClick={() => supabase.auth.signOut()}>Sair</button>
        </div>
      </header>
      {nova && <NovaRifa onCancelar={() => setNova(false)} />}
      {erro && <p role="alert" className="aviso">{erro}</p>}
      {rifas?.length === 0 && !nova && <p className="sub">Você ainda não tem rifas. Crie a primeira em “Nova rifa”.</p>}
      <div className="rifa-grade">
        {rifas?.map((r) => (
          <article key={r.id} className="rifa-card">
            <a href={`#/r/${r.codigo}/admin`} className="rifa-card-link">
              <h2>{r.nome}</h2>
              <p className="rifa-card-meta">
                {r.papel === 'superadmin' ? <span className="selo">Superadmin</span> : <span className="selo">{r.papel === 'dono' ? 'Dono' : 'Colaborador'}</span>}
                <span>{`${r.vendidos} de ${r.total} vendidos`}</span>
                {r.encerrada && <span className="selo">Encerrada</span>}
              </p>
              <span className="rifa-card-barra" aria-hidden="true"><span style={{ width: `${r.total ? Math.min(100, (r.vendidos / r.total) * 100) : 0}%` }} /></span>
              <span className="rifa-card-seta" aria-hidden="true">›</span>
            </a>
            <Compartilhar r={r} onCopiado={setCopiado} />
            {copiado === r.id && <span role="status" className="rifa-card-aviso">Link copiado</span>}
          </article>
        ))}
      </div>
    </main>
  )
}
