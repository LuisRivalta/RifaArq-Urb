import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import Lenis from 'lenis'

// Rolagem suave; quem pede menos movimento no aparelho fica com a rolagem nativa.
const progresso = document.createElement('div')
progresso.className = 'progresso-rolagem'
progresso.setAttribute('aria-hidden', 'true')
document.body.append(progresso)
const marcar = (p: number) => progresso.style.setProperty('--p', String(p || 0))

if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  new Lenis({ autoRaf: true, lerp: 0.12, allowNestedScroll: true }).on('scroll', (l: Lenis) => marcar(l.progress))
} else {
  const medir = () => marcar(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight))
  addEventListener('scroll', medir, { passive: true })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
