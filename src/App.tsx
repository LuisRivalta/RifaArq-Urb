import { useEffect, useState } from 'react'
import Publica from './pages/Publica'
import Comissao from './pages/Comissao'
import Painel from './pages/Painel'
import Entrar from './pages/Entrar'
import Convite from './pages/Convite'
import { lerRota } from './lib/rotas'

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
  switch (rota.tipo) {
    case 'redirecionar':
      return null
    case 'publica':
      return <Publica key={rota.codigo} codigo={rota.codigo} />
    case 'admin':
      return <Comissao key={rota.codigo} codigo={rota.codigo} />
    case 'entrar':
      return <Entrar />
    case 'convite':
      return <Convite key={rota.token} token={rota.token} />
    default:
      return <Painel />
  }
}
