import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { RegistroVenda } from '../components/RegistroVenda'
import { Vendas } from '../components/Vendas'
import { Vendedores } from '../components/Vendedores'
import { RankingComissao } from '../components/RankingComissao'
import { Sorteio } from '../components/Sorteio'
import { NumerosComissao } from '../components/NumerosComissao'
import { ConfiguracoesRifa } from '../components/ConfiguracoesRifa'
import { ColaboradoresRifa } from '../components/ColaboradoresRifa'

const ABAS = ['Registrar', 'Números', 'Vendas', 'Ranking', 'Vendedores', 'Sorteio'] as const
const ABAS_DONO = ['Configurações', 'Colaboradores'] as const
type Aba = (typeof ABAS)[number] | (typeof ABAS_DONO)[number]
type Rifa = { id: string; codigo: string; nome: string; total: number; papel: string; encerrada: boolean }

export default function Comissao({ codigo = '' }: { codigo?: string }) {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [rifa, setRifa] = useState<Rifa | null | undefined>(undefined)
  const [erroRifa, setErroRifa] = useState('')
  const [aba, setAba] = useState<Aba>('Registrar')
  const [vendedores, setVendedores] = useState<{ id: number; nome: string }[]>([])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const carregarRifa = useCallback(
    () =>
      supabase.rpc('minhas_rifas').then(({ data, error }) => {
        if (error) return setErroRifa('Não foi possível carregar a rifa.')
        setErroRifa('')
        setRifa(((data as Rifa[] | null) ?? []).find((r) => r.codigo === codigo) ?? null)
      }),
    [codigo],
  )

  useEffect(() => {
    if (sessao === null) window.location.hash = `#/entrar?voltar=#/r/${codigo}/admin`
    if (sessao) carregarRifa()
  }, [sessao, codigo, carregarRifa])

  const rifaId = rifa?.id
  const carregarVendedores = useCallback(() => {
    if (!rifaId) return
    supabase
      .from('vendedores')
      .select('id, nome')
      .eq('rifa_id', rifaId)
      .order('nome')
      .then(({ data }) => setVendedores((data as { id: number; nome: string }[] | null) ?? []))
  }, [rifaId])

  useEffect(() => {
    carregarVendedores()
  }, [carregarVendedores])

  const dono = rifa?.papel === 'dono' || rifa?.papel === 'superadmin'
  // Colaborador com pode_aprovar vê a aba Colaboradores só com os pedidos pendentes.
  const [aprovador, setAprovador] = useState(false)
  const meuId = sessao?.user.id
  useEffect(() => {
    setAprovador(false)
    if (!rifaId || dono || !meuId) return
    supabase.rpc('membros_rifa', { p_rifa: rifaId }).then(({ data }) =>
      setAprovador(((data as { user_id: string; pode_aprovar?: boolean }[] | null) ?? []).some((m) => m.user_id === meuId && m.pode_aprovar)),
    )
  }, [rifaId, dono, meuId])
  const abas: readonly Aba[] = dono ? [...ABAS, ...ABAS_DONO] : aprovador ? [...ABAS, 'Colaboradores'] : ABAS

  // Abas em uma linha rolavel: setas e esmaecimento so nas bordas com abas escondidas.
  const trilho = useRef<HTMLElement>(null)
  const [borda, setBorda] = useState({ esq: false, dir: false })
  const medir = useCallback(() => {
    const el = trilho.current
    if (!el) return
    const esq = el.scrollLeft > 1
    const dir = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    setBorda((b) => (b.esq === esq && b.dir === dir ? b : { esq, dir }))
  }, [])
  useEffect(() => {
    const el = trilho.current
    if (!el) return
    medir()
    el.addEventListener('scroll', medir, { passive: true })
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', medir)
      return () => { el.removeEventListener('scroll', medir); window.removeEventListener('resize', medir) }
    }
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', medir); ro.disconnect() }
  }, [medir, rifaId, abas.length])
  useEffect(() => {
    document.getElementById(`aba-${aba}`)?.scrollIntoView?.({ inline: 'center', block: 'nearest' })
  }, [aba, rifaId])
  const rolar = (sentido: 1 | -1) => trilho.current?.scrollBy({ left: sentido * trilho.current.clientWidth * 0.7 })

  function teclaAba(e: KeyboardEvent) {
    const i = abas.indexOf(aba)
    const alvo = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: abas.length - 1 }[e.key]
    if (alvo === undefined) return
    e.preventDefault()
    const nova = abas[(alvo + abas.length) % abas.length]
    setAba(nova)
    document.getElementById(`aba-${nova}`)?.focus()
  }

  if (!sessao) return null
  if (erroRifa && !rifa)
    return (
      <main className="pagina">
        <p role="alert" className="aviso">{erroRifa}</p>
      </main>
    )
  if (rifa === undefined) return null
  if (rifa === null)
    return (
      <main className="pagina">
        <p role="alert" className="aviso">Você não tem acesso a esta rifa.</p>
        <div className="sem-acesso">
          <p>Esta área é só para quem organiza a rifa. Para entrar na equipe:</p>
          <ol>
            <li>Peça ao dono da rifa o <b>link de convite</b> (fica em Colaboradores).</li>
            <li>Abra o link logado(a) nesta conta e toque em <b>Pedir para entrar</b>.</li>
            <li>Quando aprovarem, esta página abre normalmente.</li>
          </ol>
          <p className="vazio-texto">Se o dono adicionou você pelo celular, confira se entrou com esse mesmo número.</p>
        </div>
        <p><a href="#/painel">← Minhas rifas</a></p>
      </main>
    )

  return (
    <main className="pagina larga">
      <header className="topo">
        <div>
          <h1 className="nome">{rifa.nome}</h1>
          <p className="sub">Administração · {rifa.papel === 'superadmin' ? <span className="selo">Superadmin</span> : rifa.papel === 'dono' ? 'dono' : 'colaborador'}</p>
        </div>
        <button className="sair" onClick={() => supabase.auth.signOut()}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>
          Sair
        </button>
      </header>
      <div className="topo-links">
        <a href="#/painel" className="botao-link">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
          Minhas rifas
        </a>
        <a href={`#/r/${rifa.codigo}`} className="botao-link realcado">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
          Ver página pública
        </a>
      </div>
      {erroRifa && <p role="alert" className="aviso">{erroRifa}</p>}
      <div className={`abas-wrap${borda.esq ? ' esq' : ''}${borda.dir ? ' dir' : ''}`}>
        {borda.esq && <button type="button" className="seta esq" tabIndex={-1} aria-hidden="true" onClick={() => rolar(-1)}>‹</button>}
        <nav ref={trilho} className="abas" role="tablist" aria-label="Seções" onKeyDown={teclaAba}>
          {abas.map((a) => (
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
        {borda.dir && <button type="button" className="seta dir" tabIndex={-1} aria-hidden="true" onClick={() => rolar(1)}>›</button>}
      </div>
      <div id="painel" role="tabpanel" tabIndex={0} aria-labelledby={`aba-${aba}`}>
        {aba === 'Registrar' && (
          <RegistroVenda rifaId={rifa.id} total={rifa.total} encerrada={rifa.encerrada} vendedores={vendedores} onRegistrado={() => {}} onFalhou={carregarRifa} />
        )}
        {aba === 'Números' && <NumerosComissao rifaId={rifa.id} nome={rifa.nome} total={rifa.total} />}
        {aba === 'Vendas' && <Vendas rifaId={rifa.id} encerrada={rifa.encerrada} />}
        {aba === 'Ranking' && <RankingComissao rifaId={rifa.id} />}
        {aba === 'Vendedores' && <Vendedores rifaId={rifa.id} vendedores={vendedores} onMudou={carregarVendedores} />}
        {aba === 'Sorteio' && <Sorteio rifaId={rifa.id} dono={dono} onSorteou={carregarRifa} />}
        {aba === 'Configurações' && (
          <ConfiguracoesRifa rifaId={rifa.id} codigo={rifa.codigo} nome={rifa.nome} total={rifa.total} onMudou={carregarRifa} />
        )}
        {aba === 'Colaboradores' && <ColaboradoresRifa rifaId={rifa.id} dono={dono} />}
      </div>
    </main>
  )
}
