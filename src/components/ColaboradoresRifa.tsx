import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { paraLogin, mostrar } from '../lib/telefone'

type Membro = { user_id: string; email: string; papel: string; pode_aprovar?: boolean; nome?: string | null }
type Pedido = { user_id: string; email: string; nome?: string | null }

const quem = (x: { email: string; nome?: string | null }) => (x.nome ? `${x.nome} · ${mostrar(x.email)}` : mostrar(x.email))

const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const
const IconeConvite = () => (
  <svg {...svg}><path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.2 1.2" /><path d="M14 11a5 5 0 0 0-7.1 0l-3 3A5 5 0 0 0 11 21.1l1.2-1.2" /></svg>
)
const IconeCheck = () => (
  <svg {...svg}><path d="M20 6 9 17l-5-5" /></svg>
)

// dono = dono ou superadmin; sem isso, só aprova pedidos (colaborador com pode_aprovar).
export function ColaboradoresRifa({ rifaId, dono = true }: { rifaId: string; dono?: boolean }) {
  const [membros, setMembros] = useState<Membro[]>([])
  const [convites, setConvites] = useState<string[]>([])
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [token, setToken] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [avisoModal, setAvisoModal] = useState<{ ok: boolean; texto: string } | null>(null)
  const dialogo = useRef<HTMLDialogElement>(null)
  const botaoConvite = useRef<HTMLButtonElement>(null)
  const campoLink = useRef<HTMLInputElement>(null)
  const timerCopia = useRef<number>(0)
  const timerEspera = useRef<number>(0)
  const ativo = useRef(true)
  const [ocupado, setOcupado] = useState(false)
  const [rodando, setRodando] = useState(false)
  const pedidoLink = useRef(0) // fechar o modal descarta a abertura que ainda estava a caminho
  // Cada seção carrega e falha sozinha (ex.: migração ainda não rodada).
  const [falhaPedidos, setFalhaPedidos] = useState(false)
  const [falhaLink, setFalhaLink] = useState(false)
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)

  const carregar = useCallback(async () => {
    const vazio = Promise.resolve({ data: null, error: null })
    const [m, c, p, r] = await Promise.all([
      dono ? supabase.rpc('membros_rifa', { p_rifa: rifaId }) : vazio,
      dono ? supabase.from('rifa_convites').select('email').eq('rifa_id', rifaId) : vazio,
      supabase.rpc('pedidos_rifa', { p_rifa: rifaId }),
      dono ? supabase.rpc('link_convite', { p_rifa: rifaId }) : vazio,
    ])
    setFalhaPedidos(!!p.error)
    setPedidos(p.error ? [] : ((p.data as Pedido[] | null) ?? []))
    setFalhaLink(!!r.error)
    setToken(r.error ? null : ((r.data as string | null) ?? null))
    const falha = m.error ?? c.error
    if (falha) return setMsg({ ok: false, texto: 'Não foi possível carregar: ' + falha.message })
    setMembros((m.data as Membro[] | null) ?? [])
    setConvites(((c.data as { email: string }[] | null) ?? []).map((x) => x.email))
  }, [rifaId, dono])

  useEffect(() => {
    carregar()
  }, [carregar])

  useEffect(() => {
    const d = dialogo.current
    if (aberto && d && !d.open) {
      if (d.showModal) d.showModal()
      else d.setAttribute('open', '') // jsdom
    }
  }, [aberto])
  useEffect(() => {
    ativo.current = true
    return () => {
      ativo.current = false
      window.clearTimeout(timerCopia.current)
      window.clearTimeout(timerEspera.current)
    }
  }, [])

  const linkConvite = token ? `${window.location.origin}${window.location.pathname}#/convite/${token}` : ''

  // Espera 0,5 s (micro-loading) em paralelo com buscar/gerar o link; só abre o modal quando os dois terminam.
  async function convidarPorLink() {
    setGerando(true)
    setMsg(null)
    setAvisoModal(null)
    setCopiado(false)
    const meu = ++pedidoLink.current
    const espera = new Promise((r) => (timerEspera.current = window.setTimeout(r, 500)))
    const obter = async () => {
      const atual = await supabase.rpc('link_convite', { p_rifa: rifaId })
      if (atual.error || atual.data) return atual
      return supabase.rpc('gerar_link_convite', { p_rifa: rifaId })
    }
    try {
      const [{ data, error }] = await Promise.all([obter(), espera])
      if (!ativo.current || meu !== pedidoLink.current) return
      if (error || !data) return setMsg({ ok: false, texto: error?.message ?? 'Não foi possível gerar o link.' })
      setToken(data as string)
      setAberto(true)
    } catch {
      if (ativo.current) setMsg({ ok: false, texto: 'Falha de conexão. Tente de novo.' })
    } finally {
      if (ativo.current) setGerando(false)
    }
  }

  function fechar() {
    pedidoLink.current++
    const d = dialogo.current
    if (d?.open) {
      if (d.close) d.close()
      else d.removeAttribute('open')
    }
    setAberto(false)
    botaoConvite.current?.focus()
  }

  async function trocarLink() {
    if (!window.confirm('Trocar o link? O link atual deixa de funcionar.')) return
    setOcupado(true)
    try {
      const { data, error } = await supabase.rpc('gerar_link_convite', { p_rifa: rifaId })
      if (!ativo.current) return
      if (error) return setAvisoModal({ ok: false, texto: error.message })
      setToken(data as string)
      setCopiado(false)
      setAvisoModal({ ok: true, texto: 'Link anterior desativado.' })
    } catch {
      if (ativo.current) setAvisoModal({ ok: false, texto: 'Falha de conexão. Tente de novo.' })
    } finally {
      if (ativo.current) setOcupado(false)
    }
  }

  async function desativarLink() {
    if (!window.confirm('Desativar o link? Ninguém mais consegue pedir entrada por ele.')) return
    setOcupado(true)
    try {
      const { error } = await supabase.rpc('desativar_link_convite', { p_rifa: rifaId })
      if (!ativo.current) return
      if (error) return setAvisoModal({ ok: false, texto: error.message })
      setToken(null)
      fechar()
      setMsg({ ok: true, texto: 'Link desativado.' })
    } catch {
      if (ativo.current) setAvisoModal({ ok: false, texto: 'Falha de conexão. Tente de novo.' })
    } finally {
      if (ativo.current) setOcupado(false)
    }
  }

  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(linkConvite)
      setCopiado(true)
      setAvisoModal(null)
      window.clearTimeout(timerCopia.current)
      timerCopia.current = window.setTimeout(() => setCopiado(false), 2000)
    } catch {
      campoLink.current?.focus()
      campoLink.current?.select()
      setAvisoModal({ ok: false, texto: 'Selecione e copie manualmente' })
    }
  }

  async function compartilharLink() {
    try {
      await navigator.share({ title: 'Convite para organizar a rifa', url: linkConvite })
    } catch {
      // cancelado pelo usuário
    }
  }

  async function rodar(fn: string, args: Record<string, unknown>, ok: string) {
    if (rodando) return
    setRodando(true)
    try {
      const { error } = await supabase.rpc(fn, { p_rifa: rifaId, ...args })
      if (ativo.current) setMsg(error ? { ok: false, texto: error.message } : { ok: true, texto: ok })
    } catch {
      if (ativo.current) setMsg({ ok: false, texto: 'Falha de conexão. Tente de novo.' })
    } finally {
      if (ativo.current) {
        setRodando(false)
        carregar()
      }
    }
  }

  async function convidar(e: FormEvent) {
    e.preventDefault()
    const v = paraLogin(email)
    if (!v) return setMsg({ ok: false, texto: 'Informe um celular com DDD.' })
    if (membros.some((m) => m.email.toLowerCase() === v.toLowerCase()))
      return setMsg({ ok: false, texto: 'Essa pessoa já faz parte da rifa.' })
    const { data, error } = await supabase.rpc('convidar_colaborador', { p_rifa: rifaId, p_email: v })
    if (error) return setMsg({ ok: false, texto: error.message })
    setEmail('')
    setMsg({
      ok: true,
      texto: data === 'adicionado' ? 'Adicionado(a) à rifa.' : 'Convite guardado. Peça para a pessoa criar a conta com este celular.',
    })
    carregar()
  }

  const pedidosBloco = (
    <div className="bloco">
      <h3>Pedidos pendentes</h3>
      {falhaPedidos ? (
        <p role="alert" className="aviso">Não foi possível carregar os pedidos.</p>
      ) : (
        pedidos.length === 0 && <p className="vazio-texto">Nenhum pedido pendente</p>
      )}
      <ul className="lista" aria-label="Pedidos pendentes">
        {pedidos.map((p) => (
          <li key={p.user_id} className="topo">
            <span className="email-linha" title={quem(p)}>{quem(p)}</span>
            <span className="topo-acoes">
              <button className="primario" disabled={rodando} onClick={() => rodar('aprovar_pedido', { p_user: p.user_id }, `${quem(p)} agora é colaborador(a).`)}>
                Aprovar
              </button>
              <button className="secundario" disabled={rodando} onClick={() => rodar('recusar_pedido', { p_user: p.user_id }, 'Pedido recusado.')}>
                Recusar
              </button>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )

  const mensagem = msg && (
    <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'ok' : 'aviso'}>
      {msg.texto}
    </p>
  )

  if (!dono)
    return (
      <section className="cartao">
        {mensagem}
        {pedidosBloco}
      </section>
    )

  return (
    <section className="cartao">
      {mensagem}
      <div className="bloco">
        <h3>Link de convite</h3>
        <p className="vazio-texto">Convide alguém para organizar esta rifa com um link. Você aprova cada pedido antes de a pessoa entrar.</p>
        {falhaLink ? (
          <p role="alert" className="aviso">Link de convite indisponível no momento.</p>
        ) : (
          <div>
            <button type="button" ref={botaoConvite} className="primario convite-botao" onClick={convidarPorLink} disabled={gerando}>
              {gerando ? <span className="giro" aria-hidden="true" /> : <IconeConvite />}
              {gerando ? 'Gerando…' : 'Convidar por link'}
            </button>
          </div>
        )}
      </div>

      <dialog
        ref={dialogo}
        className="modal modal-convite"
        aria-labelledby="convite-titulo"
        onClick={(e) => e.target === e.currentTarget && fechar()}
        onCancel={(e) => {
          e.preventDefault()
          fechar()
        }}
      >
        {aberto && (
          <div className="modal-corpo">
            <header className="modal-topo">
              <h2 id="convite-titulo">Link de convite</h2>
              <button type="button" className="fechar" aria-label="Fechar" onClick={fechar}>×</button>
            </header>
            <div className="convite-miolo">
              <p className="vazio-texto">Quem abrir pede para entrar. Você aprova em Pedidos pendentes.</p>
              <input
                ref={campoLink}
                className="convite-campo"
                readOnly
                aria-label="Link"
                value={linkConvite}
                onFocus={(e) => e.currentTarget.select()}
              />
              {avisoModal && (
                <p role={avisoModal.ok ? 'status' : 'alert'} className={avisoModal.ok ? 'ok' : 'aviso'}>{avisoModal.texto}</p>
              )}
              <button type="button" className="primario convite-copiar" onClick={copiarLink}>
                {copiado ? <IconeCheck /> : null}
                {copiado ? 'Copiado!' : 'Copiar link'}
              </button>
              {typeof navigator.share === 'function' && (
                <button type="button" className="secundario convite-copiar" onClick={compartilharLink}>Compartilhar</button>
              )}
              <div className="convite-rodape">
                <button type="button" className="texto" onClick={trocarLink} disabled={ocupado}>Trocar link</button>
                <button type="button" className="texto" onClick={desativarLink} disabled={ocupado}>Desativar link</button>
              </div>
            </div>
          </div>
        )}
      </dialog>

      {pedidosBloco}

      <form className="bloco" onSubmit={convidar} noValidate>
        <h3>Adicionar colaborador</h3>
        <label>
          Celular
          <input type="tel" inputMode="tel" placeholder="(11) 99999-9999" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <p className="vazio-texto">Dica: peça para a pessoa criar a conta antes — assim ela entra na hora.</p>
        <div><button type="submit" className="primario">Adicionar</button></div>
      </form>

      <div className="bloco">
        <h3>Membros</h3>
        <ul className="lista" aria-label="Membros">
          {membros.map((m) => (
            <li key={m.user_id} className="topo">
              <span className="email-linha" title={quem(m)}>{quem(m)} · {m.papel}</span>
              {m.papel !== 'dono' && (
                <button
                  type="button"
                  role="switch"
                  className="chave"
                  aria-checked={!!m.pode_aprovar}
                  disabled={rodando}
                  aria-label={`Pode aprovar novos membros: ${quem(m)}`}
                  onClick={() =>
                    rodar(
                      'definir_pode_aprovar',
                      { p_user: m.user_id, p_valor: !m.pode_aprovar },
                      m.pode_aprovar ? 'Permissão de aprovar removida.' : 'Agora pode aprovar novos membros.',
                    )
                  }
                >
                  <span className="chave-trilho" aria-hidden="true" />
                  Pode aprovar novos membros
                </button>
              )}
              {m.papel !== 'dono' && (
                <button
                  className="secundario"
                  disabled={rodando}
                  onClick={() =>
                    window.confirm(`Remover ${quem(m)} da rifa?`) &&
                    rodar('remover_colaborador', { p_user: m.user_id }, 'Colaborador removido.')
                  }
                >
                  Remover
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="bloco">
        <h3>Convites pendentes</h3>
        {convites.length === 0 && <p className="vazio-texto">Nenhum convite pendente</p>}
        <ul className="lista" aria-label="Convites pendentes">
          {convites.map((c) => (
            <li key={c} className="topo">
              <span className="email-linha" title={mostrar(c)}>{mostrar(c)}</span>
              <button className="secundario" disabled={rodando} onClick={() => rodar('cancelar_convite', { p_email: c }, 'Convite cancelado.')}>
                Cancelar
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
