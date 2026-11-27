import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')

  async function entrar(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    setErro(error ? 'E-mail ou senha incorretos.' : '')
  }

  return (
    <form className="form" onSubmit={entrar}>
      <a href="#/" className="acesso-comissao">← Voltar para a rifa</a>
      <h1>Comissão</h1>
      <label>
        E-mail
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label>
        Senha
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
      </label>
      <button type="submit" className="primario">Entrar</button>
      {erro && (
        <p role="alert" className="aviso">
          {erro}
        </p>
      )}
    </form>
  )
}
