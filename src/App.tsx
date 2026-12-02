import { useEffect, useState } from 'react'
import Publica from './pages/Publica'
import Comissao from './pages/Comissao'
import Painel from './pages/Painel'
import Entrar from './pages/Entrar'
import Convite from './pages/Convite'
import Inicio from './pages/Inicio'
import { lerRota } from './lib/rotas'

function Credito() {
  return (
    <footer className="credito">
      <p className="credito-chamada">Quer um site ou sistema assim? Fale comigo.</p>
      <p className="credito-nome">
        Feito por <b>Luis Gustavo Rivalta</b>
      </p>
      <ul className="credito-links">
        <li>
          <a href="https://www.linkedin.com/in/luisrivalta" target="_blank" rel="noopener noreferrer">
            LinkedIn
          </a>
        </li>
        <li>
          <a href="https://github.com/LuisRivalta" target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
        </li>
      </ul>
    </footer>
  )
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const f = () => setHash(window.location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  const rota = lerRota(hash)
  const para = rota.tipo === 'redirecionar' ? rota.para : null
  useEffect(() => {
    if (para) window.location.replace(para)
  }, [para])
  if (rota.tipo === 'redirecionar') return null
  return (
    <>
      {rota.tipo === 'inicio' ? (
        <Inicio />
      ) : rota.tipo === 'publica' ? (
        <Publica key={rota.codigo} codigo={rota.codigo} />
      ) : rota.tipo === 'admin' ? (
        <Comissao key={rota.codigo} codigo={rota.codigo} />
      ) : rota.tipo === 'entrar' ? (
        <Entrar />
      ) : rota.tipo === 'convite' ? (
        <Convite key={rota.token} token={rota.token} />
      ) : (
        <Painel />
      )}
      <Credito />
    </>
  )
}
