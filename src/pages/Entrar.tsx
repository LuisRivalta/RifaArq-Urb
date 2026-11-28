import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

function destino() {
  const voltar = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('voltar')
  // Só hashes internos, para não virar redirecionamento aberto.
  return voltar && voltar.startsWith('#/') ? voltar : '#/painel'
}

export default function Entrar() {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      const { data, error } =
        modo === 'entrar'
          ? await supabase.auth.signInWithPassword({ email, password: senha })
          : await supabase.auth.signUp({ email, password: senha })
      if (!error && !data.session && modo === 'criar') return setErro('Conta criada. Confirme o e-mail e entre.')
      if (error || !data.session)
        return setErro(
          modo === 'entrar'
            ? 'E-mail ou senha incorretos.'
            : error?.message.includes('registered')
              ? 'Este e-mail já tem conta. Use a aba Entrar.'
              : 'Não foi possível criar a conta. Confira o e-mail e use uma senha de pelo menos 6 caracteres.',
        )
      await supabase.rpc('aceitar_convites')
      window.location.hash = destino()
    } catch {
      setErro('Sem conexão. Tente de novo em instantes.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="pagina">
      <form className="form" onSubmit={enviar}>
        <a href="#/" className="acesso-comissao">← Voltar para a rifa</a>
        <h1>Lote da Sorte</h1>
        <div className="abas" role="tablist" aria-label="Acesso">
          <button type="button" role="tab" aria-selected={modo === 'entrar'} onClick={() => setModo('entrar')}>
            Entrar
          </button>
          <button type="button" role="tab" aria-selected={modo === 'criar'} onClick={() => setModo('criar')}>
            Criar conta
          </button>
        </div>
        <label>
          E-mail
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Senha
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            minLength={modo === 'criar' ? 6 : undefined}
            autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
            required
          />
        </label>
        <button type="submit" className="primario" disabled={enviando}>
          {modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </button>
        {erro && (
          <p role="alert" className="aviso">
            {erro}
          </p>
        )}
      </form>
    </main>
  )
}
