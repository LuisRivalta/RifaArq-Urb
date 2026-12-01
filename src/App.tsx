import { useEffect, useState } from 'react'
import Publica from './pages/Publica'
import Comissao from './pages/Comissao'
import Painel from './pages/Painel'
import Entrar from './pages/Entrar'
import Convite from './pages/Convite'
import { lerRota } from './lib/rotas'

const WHATS = 'https://wa.me/5516994135663?text=' + encodeURIComponent('Oi Luis! Vi o site da rifa e quero conversar sobre um site/sistema.')

function Credito() {
  return (
    <footer className="credito">
      <p className="credito-chamada">Quer um site ou sistema assim? Fale comigo.</p>
      <p className="credito-nome">
        Feito por <b>Luis Gustavo Rivalta</b>
      </p>
      <ul className="credito-links">
        <li>
          <a className="credito-whats" href={WHATS} target="_blank" rel="noopener noreferrer">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3c-.2.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"
              />
            </svg>
            WhatsApp (16) 99413-5663
          </a>
        </li>
        <li>
          <a href="mailto:luisg16fernandes@gmail.com">luisg16fernandes@gmail.com</a>
        </li>
        <li>
          <a href="https://www.instagram.com/luis_rivalta" target="_blank" rel="noopener noreferrer">
            Instagram @luis_rivalta
          </a>
        </li>
        <li>
          <a href="https://www.linkedin.com/in/luisrivalta" target="_blank" rel="noopener noreferrer">
            LinkedIn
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
      {rota.tipo === 'publica' ? (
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
