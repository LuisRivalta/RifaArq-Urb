import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { NOME_DO_APP } from '../lib/marca'

export default function Inicio() {
  const [logado, setLogado] = useState(false)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setLogado(!!data.session))
  }, [])

  return (
    <main className="pagina">
      <header>
        <h1 className="nome">{NOME_DO_APP}</h1>
        <p className="sub">Rifas online, do jeito simples</p>
      </header>
      <section className="crie-rifa" aria-labelledby="inicio-titulo">
        <h2 id="inicio-titulo">Faça sua rifa em minutos</h2>
        <p>Venda por vendedor, ranking, comprovante do Pix e sorteio ao vivo num link só. É grátis.</p>
        <a href={logado ? '#/painel' : '#/entrar'} className="crie-rifa-botao">Criar minha rifa</a>
      </section>
      <a href="#/entrar" className="acesso-comissao">Entrar</a>
    </main>
  )
}
