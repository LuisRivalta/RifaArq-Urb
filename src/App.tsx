import { useEffect, useState } from 'react'
import Publica from './pages/Publica'
import Comissao from './pages/Comissao'

export default function App() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const f = () => setHash(window.location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return hash === '#/comissao' ? <Comissao /> : <Publica />
}
