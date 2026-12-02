// Animação do sorteio: os números concorrentes se apagam em levas até sobrar o vencedor,
// que sai da grade e vai para o centro da tela com uma explosão. É só visual: o vencedor
// já foi gravado no banco antes.

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
const calmo = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const podeAnimar = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function'

type Opcoes = {
  candidatos: number[]
  vencedor: number
  celula: (n: number) => HTMLElement | null
  titulo: string
  detalhe?: string
  /** Abortar (ex.: o componente saiu da tela) para a animação e tira a tela de vitória. */
  sinal?: AbortSignal
}

/** Roda a animação e devolve uma função que desfaz as marcas deixadas na grade. */
export async function animarSorteio({ candidatos, vencedor, celula, titulo, detalhe, sinal }: Opcoes): Promise<() => void> {
  const marcados: HTMLElement[] = []
  const limpar = () => marcados.forEach((el) => el.classList.remove('fora', 'vence'))
  if (!podeAnimar() || sinal?.aborted) return limpar

  const ordem = candidatos.filter((n) => n !== vencedor).sort(() => Math.random() - 0.5)
  if (!calmo()) {
    let i = 0
    while (i < ordem.length) {
      const resta = ordem.length - i
      const leva = Math.max(1, Math.round(resta * 0.16))
      for (const n of ordem.slice(i, i + leva)) {
        const el = celula(n)
        if (!el) continue
        el.classList.add('fora')
        marcados.push(el)
        el.animate([{ transform: 'scale(1.15)', filter: 'brightness(1.8)' }, { transform: 'scale(1)', filter: 'none' }], {
          duration: 380,
          easing: 'cubic-bezier(.16,1,.3,1)',
        })
      }
      i += leva
      await espera(resta > 40 ? 90 : resta > 8 ? 160 : 260 + (8 - resta) * 40)
      if (sinal?.aborted) return limpar
    }
  }
  const cel = celula(vencedor)
  if (cel) {
    cel.classList.add('vence')
    marcados.push(cel)
    cel.scrollIntoView?.({ block: 'center', behavior: calmo() ? 'auto' : 'smooth' })
    if (!calmo()) {
      await espera(350)
      await cel
        .animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], {
          duration: 520,
          easing: 'cubic-bezier(.34,1.56,.64,1)',
        })
        .finished.catch(() => {})
    }
  }
  if (sinal?.aborted) return limpar
  await vitoria(cel, vencedor, titulo, detalhe, sinal)
  return limpar
}

// Tela de vitória: o número voa de onde está até o centro da tela e explode em anéis e faíscas.
async function vitoria(origem: HTMLElement | null, vencedor: number, titulo: string, detalhe?: string, sinal?: AbortSignal) {
  const tam = Math.min(220, window.innerWidth * 0.55)
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const cena = document.createElement('div')
  cena.className = 'vitoria'
  cena.setAttribute('role', 'dialog')
  cena.setAttribute('aria-modal', 'true')
  cena.setAttribute('aria-label', `${titulo}: número ${vencedor}`)
  cena.tabIndex = -1
  const t = document.createElement('p')
  t.className = 'vitoria-titulo'
  t.textContent = titulo
  const d = document.createElement('p')
  d.className = 'vitoria-detalhe'
  d.textContent = detalhe ?? ''
  const dica = document.createElement('p')
  dica.className = 'vitoria-dica'
  dica.textContent = 'Toque para fechar'
  const v = document.createElement('div')
  v.className = 'voador'
  v.textContent = String(vencedor)
  cena.append(t, d, dica, v)
  const antes = document.activeElement as HTMLElement | null
  document.body.append(cena)
  cena.focus()

  const fechou = new Promise<void>((resolve) => {
    const fechar = () => {
      cena.remove()
      document.removeEventListener('keydown', tecla)
      sinal?.removeEventListener('abort', fechar)
      if (antes?.isConnected) antes.focus()
      resolve()
    }
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar()
    cena.addEventListener('click', fechar)
    document.addEventListener('keydown', tecla)
    sinal?.addEventListener('abort', fechar)
  })

  const fim = { left: cx - tam / 2 + 'px', top: cy - tam / 2 + 'px', width: tam + 'px', height: tam + 'px', fontSize: tam * 0.4 + 'px' }
  if (calmo() || !origem) {
    Object.assign(v.style, fim)
    return fechou
  }
  const r = origem.getBoundingClientRect()
  cena.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, fill: 'forwards' })
  await v
    .animate(
      [
        { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', fontSize: r.width * 0.36 + 'px', borderWidth: '2px' },
        { ...fim, borderWidth: '6px' },
      ],
      { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'forwards' },
    )
    .finished.catch(() => {})
  if (!cena.isConnected) return fechou

  for (const [atraso, escala] of [[0, 2.6], [140, 3.6]]) {
    const anel = document.createElement('div')
    anel.className = 'vitoria-anel'
    Object.assign(anel.style, { left: fim.left, top: fim.top, width: fim.width, height: fim.height })
    cena.append(anel)
    anel.animate([{ transform: 'scale(1)', opacity: 0.9 }, { transform: `scale(${escala})`, opacity: 0 }], {
      duration: 900,
      delay: atraso,
      easing: 'cubic-bezier(.16,1,.3,1)',
      fill: 'forwards',
    })
  }
  const cores = ['var(--realce)', '#4f8dff', '#38d4c4', '#e6f2f7', '#1e4fd8']
  for (let i = 0; i < 36; i++) {
    const f = document.createElement('span')
    f.className = 'vitoria-faisca'
    const ang = (i / 36) * Math.PI * 2 + Math.random() * 0.2
    const dist = tam * (0.8 + Math.random() * 0.9)
    const lado = 6 + Math.random() * 6 + 'px'
    Object.assign(f.style, { left: cx + 'px', top: cy + 'px', width: lado, height: lado, background: cores[i % cores.length] })
    cena.append(f)
    f.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist}px)) scale(.3)`, opacity: 0 },
      ],
      { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.12,.8,.3,1)', fill: 'forwards' },
    )
  }
  v.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], {
    duration: 600,
    easing: 'cubic-bezier(.34,1.56,.64,1)',
  })
  return fechou
}
