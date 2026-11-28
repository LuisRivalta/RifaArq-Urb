import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Membro = { user_id: string; email: string; papel: string }

export function ColaboradoresRifa({ rifaId }: { rifaId: string }) {
  const [membros, setMembros] = useState<Membro[]>([])
  const [convites, setConvites] = useState<string[]>([])
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)

  const carregar = useCallback(async () => {
    const [m, c] = await Promise.all([
      supabase.rpc('membros_rifa', { p_rifa: rifaId }),
      supabase.from('rifa_convites').select('email').eq('rifa_id', rifaId),
    ])
    const falha = m.error ?? c.error
    if (falha) return setMsg({ ok: false, texto: 'Não foi possível carregar: ' + falha.message })
    setMembros((m.data as Membro[] | null) ?? [])
    setConvites(((c.data as { email: string }[] | null) ?? []).map((x) => x.email))
  }, [rifaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function rodar(fn: string, args: Record<string, string>, ok: string) {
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

  return (
    <section className="cartao">
      <form className="bloco" onSubmit={convidar} noValidate>
        <h3>Adicionar colaborador</h3>
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <p className="vazio-texto">Dica: peça para a pessoa criar a conta antes — assim ela entra na hora.</p>
        {msg && (
          <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'ok' : 'aviso'}>
            {msg.texto}
          </p>
        )}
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
