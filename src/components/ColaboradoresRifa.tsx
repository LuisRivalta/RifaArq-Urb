import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Membro = { user_id: string; email: string; papel: string; pode_aprovar?: boolean }
type Pedido = { user_id: string; email: string }

// dono = dono ou superadmin; sem isso, só aprova pedidos (colaborador com pode_aprovar).
export function ColaboradoresRifa({ rifaId, dono = true }: { rifaId: string; dono?: boolean }) {
  const [membros, setMembros] = useState<Membro[]>([])
  const [convites, setConvites] = useState<string[]>([])
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [token, setToken] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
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

  const linkConvite = token ? `${window.location.origin}${window.location.pathname}#/convite/${token}` : ''

  async function gerarLink() {
    if (token && !window.confirm('Trocar o link? O link atual deixa de funcionar.')) return
    const { data, error } = await supabase.rpc('gerar_link_convite', { p_rifa: rifaId })
    if (error) return setMsg({ ok: false, texto: error.message })
    setToken(data as string)
    setCopiado(false)
    setMsg({ ok: true, texto: token ? 'Link trocado. O anterior não funciona mais.' : 'Link de convite criado.' })
  }

  async function copiarLink() {
    try {
      await navigator.clipboard.writeText(linkConvite)
      setCopiado(true)
    } catch {
      window.prompt('Copie o link de convite:', linkConvite)
    }
  }

  async function compartilharLink() {
    if (!navigator.share) return copiarLink()
    try {
      await navigator.share({ title: 'Convite para organizar a rifa', url: linkConvite })
    } catch {
      // cancelado pelo usuário
    }
  }

  async function rodar(fn: string, args: Record<string, unknown>, ok: string) {
    const { error } = await supabase.rpc(fn, { p_rifa: rifaId, ...args })
    setMsg(error ? { ok: false, texto: error.message } : { ok: true, texto: ok })
    carregar()
  }

  async function convidar(e: FormEvent) {
    e.preventDefault()
    const v = email.trim()
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return setMsg({ ok: false, texto: 'Informe um e-mail válido.' })
    if (membros.some((m) => m.email.toLowerCase() === v.toLowerCase()))
      return setMsg({ ok: false, texto: 'Essa pessoa já faz parte da rifa.' })
    const { data, error } = await supabase.rpc('convidar_colaborador', { p_rifa: rifaId, p_email: v })
    if (error) return setMsg({ ok: false, texto: error.message })
    setEmail('')
    setMsg({
      ok: true,
      texto: data === 'adicionado' ? 'Adicionado(a) à rifa.' : 'Convite guardado. Peça para a pessoa criar a conta com este e-mail.',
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
            <span>{p.email}</span>
            <span className="topo-acoes">
              <button className="primario" onClick={() => rodar('aprovar_pedido', { p_user: p.user_id }, `${p.email} agora é colaborador(a).`)}>
                Aprovar
              </button>
              <button className="secundario" onClick={() => rodar('recusar_pedido', { p_user: p.user_id }, 'Pedido recusado.')}>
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
      <div className="bloco">
        <h3>Link de convite</h3>
        <p className="vazio-texto">Quem abrir o link pede para entrar; você (ou quem pode aprovar) aceita em Pedidos pendentes.</p>
        {falhaLink ? (
          <p role="alert" className="aviso">Link de convite indisponível no momento.</p>
        ) : token ? (
          <>
            <p><a href={`#/convite/${token}`}>{linkConvite}</a></p>
            <div className="topo-acoes">
              <button type="button" className="secundario" onClick={copiarLink}>{copiado ? 'Copiado!' : 'Copiar link'}</button>
              <button type="button" className="secundario" onClick={compartilharLink}>Compartilhar</button>
              <button type="button" className="secundario" onClick={gerarLink}>Trocar link</button>
              <button
                type="button"
                className="secundario"
                onClick={() =>
                  window.confirm('Desativar o link? Ninguém mais consegue pedir entrada por ele.') &&
                  rodar('desativar_link_convite', {}, 'Link desativado.')
                }
              >
                Desativar
              </button>
            </div>
          </>
        ) : (
          <div><button type="button" className="primario" onClick={gerarLink}>Gerar link</button></div>
        )}
      </div>

      {pedidosBloco}

      <form className="bloco" onSubmit={convidar} noValidate>
        <h3>Adicionar colaborador</h3>
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <p className="vazio-texto">Dica: peça para a pessoa criar a conta antes — assim ela entra na hora.</p>
        {mensagem}
        <div><button type="submit" className="primario">Adicionar</button></div>
      </form>

      <div className="bloco">
        <h3>Membros</h3>
        <ul className="lista" aria-label="Membros">
          {membros.map((m) => (
            <li key={m.user_id} className="topo">
              <span>{m.email} · {m.papel}</span>
              {m.papel !== 'dono' && (
                <button
                  type="button"
                  role="switch"
                  className="chave"
                  aria-checked={!!m.pode_aprovar}
                  aria-label={`Pode aprovar novos membros: ${m.email}`}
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
                  onClick={() =>
                    window.confirm(`Remover ${m.email} da rifa?`) &&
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
              <span>{c}</span>
              <button className="secundario" onClick={() => rodar('cancelar_convite', { p_email: c }, 'Convite cancelado.')}>
                Cancelar
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
