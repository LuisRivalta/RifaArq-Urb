import { useEffect, useState } from 'react'
import Publica from './pages/Publica'

export default function App() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const f = () => setHash(window.location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  // Task 4 troca o placeholder por <Comissao />
  return hash === '#/comissao' ? <p>Área da comissão</p> : <Publica />
}
