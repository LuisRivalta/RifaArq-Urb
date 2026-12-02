import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { paraLogin } from '../lib/telefone'

function destino() {
  const voltar = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('voltar')
  // Só hashes internos, para não virar redirecionamento aberto.
  return voltar && voltar.startsWith('#/') ? voltar : '#/painel'
}

// Tela de transição: mensagem neutra, com o primeiro nome quando houver.
export function saudacao(nome?: string) {
  const primeiro = nome?.trim().split(/\s+/)[0]
  return primeiro ? `Olá, ${primeiro}! Que bom ter você aqui.` : 'Olá! Que bom ter você aqui.'
}

export default function Entrar() {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [nome, setNome] = useState('')
  const [boasVindas, setBoasVindas] = useState('')
  const [celular, setCelular] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const email = paraLogin(celular)
    const porEmail = celular.includes('@')
    if (!email) return setErro(porEmail ? 'Informe um e-mail válido.' : 'Informe um celular com DDD.')
    const nomeLimpo = nome.trim().replace(/\s+/g, ' ')
    if (modo === 'criar' && nomeLimpo.split(' ').length < 2) return setErro('Informe seu nome completo.')
    setEnviando(true)
    try {
      const { data, error } =
        modo === 'entrar'
          ? await supabase.auth.signInWithPassword({ email, password: senha })
          : await supabase.auth.signUp({ email, password: senha, options: { data: { display_name: nomeLimpo } } })
      if (!error && !data.session && modo === 'criar') return setErro('Conta criada. Agora é só entrar.')
      if (error || !data.session)
        return setErro(
          modo === 'entrar'
            ? porEmail
              ? 'E-mail ou senha incorretos.'
              : 'Celular ou senha incorretos.'
            : error?.message.includes('registered')
              ? `Este ${porEmail ? 'e-mail' : 'celular'} já tem conta. Use a aba Entrar.`
              : 'Não foi possível criar a conta. Use uma senha de pelo menos 6 caracteres.',
        )
      await supabase.rpc('aceitar_convites')
      setBoasVindas(saudacao(data.session.user?.user_metadata?.display_name))
      const ir = destino()
      setTimeout(() => (window.location.hash = ir), 1600)
    } catch {
      setErro('Sem conexão. Tente de novo em instantes.')
    } finally {
      setEnviando(false)
    }
  }

  if (boasVindas)
    return (
      <main className="boas-vindas" role="status">
        <h1>{boasVindas}</h1>
      </main>
    )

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
        {modo === 'criar' && (
          <label>
            Nome completo
            <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" required />
          </label>
        )}
        <label>
          Celular
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(11) 99999-9999"
            value={celular}
            onChange={(e) => setCelular(e.target.value)}
            required
          />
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
