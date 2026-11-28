import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

type Info = { rifa_nome: string; codigo: string }

export default function Convite({ token }: { token: string }) {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [info, setInfo] = useState<Info | null | undefined>(undefined)
  const [resultado, setResultado] = useState<'pedido' | 'ja_membro' | null>(null)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    supabase.rpc('info_convite', { p_token: token }).then(({ data, error }) => setInfo(error ? null : ((data as Info | null) ?? null)))
  }, [token])

  async function pedir() {
    setErro('')
    setEnviando(true)
    const { data, error } = await supabase.rpc('pedir_entrada', { p_token: token })
    setEnviando(false)
    if (error) return setErro(error.message)
    setResultado(data === 'ja_membro' ? 'ja_membro' : 'pedido')
  }

  return (
    <main className="pagina">
      <section className="form">
        <h1>Lote da Sorte</h1>
        {info === undefined || sessao === undefined ? (
          <p className="vazio-texto">Carregando…</p>
        ) : info === null ? (
          <p role="alert" className="aviso">Link de convite inválido ou desativado.</p>
        ) : (
          <>
            <p>Você foi convidado(a) para organizar a rifa <strong>{info.rifa_nome}</strong>.</p>
            {resultado === 'pedido' ? (
              <p role="status" className="ok">Pedido enviado! Aguarde a aprovação do organizador.</p>
            ) : resultado === 'ja_membro' ? (
              <>
                <p role="status" className="ok">Você já faz parte desta rifa.</p>
                <a href={`#/r/${info.codigo}/admin`}>Ir para a administração</a>
              </>
            ) : sessao ? (
              <div><button className="primario" disabled={enviando} onClick={pedir}>Pedir para entrar</button></div>
            ) : (
              <a href={`#/entrar?voltar=${encodeURIComponent('#/convite/' + token)}`}>Entre ou crie sua conta para pedir entrada</a>
            )}
            {erro && <p role="alert" className="aviso">{erro}</p>}
          </>
        )}
      </section>
    </main>
  )
}
