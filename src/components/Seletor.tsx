import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

export type Opcao = { valor: string; rotulo: string }

type Props = {
  rotulo: string
  opcoes: Opcao[]
  valor: string
  onChange: (valor: string) => void
  placeholder?: string
}

/** Select personalizado: botao + listbox (padrao ARIA "select-only combobox"). */
export function Seletor({ rotulo, opcoes, valor, onChange, placeholder = 'Selecione…' }: Props) {
  const id = useId()
  const [aberto, setAberto] = useState(false)
  const [ativo, setAtivo] = useState(0)
  const raiz = useRef<HTMLDivElement>(null)
  const busca = useRef({ texto: '', ate: 0 })
  const atual = opcoes.find((o) => o.valor === valor)

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false)
    }
    document.addEventListener('pointerdown', fora)
    return () => document.removeEventListener('pointerdown', fora)
  }, [aberto])

  useEffect(() => {
    if (aberto) document.getElementById(`${id}-${ativo}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [aberto, ativo, id])

  function abrir() {
    setAtivo(Math.max(0, opcoes.findIndex((o) => o.valor === valor)))
    setAberto(true)
  }

  function escolher(i: number) {
    if (opcoes[i]) onChange(opcoes[i].valor)
    setAberto(false)
  }

  function tecla(e: KeyboardEvent) {
    const ultimo = opcoes.length - 1
    const mover = (i: number) => {
      e.preventDefault()
      if (!aberto) abrir()
      setAtivo(Math.min(ultimo, Math.max(0, i)))
    }
    switch (e.key) {
      case 'ArrowDown': return aberto ? mover(ativo + 1) : (e.preventDefault(), abrir())
      case 'ArrowUp': return aberto ? mover(ativo - 1) : (e.preventDefault(), abrir())
      case 'Home': return mover(0)
      case 'End': return mover(ultimo)
      case 'Enter':
      case ' ':
        e.preventDefault()
        return aberto ? escolher(ativo) : abrir()
      case 'Escape':
        if (aberto) { e.preventDefault(); setAberto(false) }
        return
      case 'Tab':
        return setAberto(false)
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const b = busca.current
      b.texto = (Date.now() < b.ate ? b.texto : '') + e.key.toLowerCase()
      b.ate = Date.now() + 600
      const i = opcoes.findIndex((o) => o.rotulo.toLowerCase().startsWith(b.texto))
      if (i >= 0) mover(i)
    }
  }

  return (
    <div className="seletor" ref={raiz}>
      <span className="rotulo" id={`${id}-rotulo`}>{rotulo}</span>
      <button
        type="button"
        role="combobox"
        className="seletor-botao"
        aria-labelledby={`${id}-rotulo`}
        aria-haspopup="listbox"
        aria-expanded={aberto}
        aria-controls={aberto ? `${id}-lista` : undefined}
        aria-activedescendant={aberto && opcoes.length ? `${id}-${ativo}` : undefined}
        onClick={() => (aberto ? setAberto(false) : abrir())}
        onKeyDown={tecla}
      >
        <span className={atual ? undefined : 'vazio'}>{atual?.rotulo ?? placeholder}</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18">
          <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
      {aberto && (
        <ul className="seletor-lista" role="listbox" id={`${id}-lista`} aria-labelledby={`${id}-rotulo`} tabIndex={-1}>
          {opcoes.length === 0 && <li className="vazio">Nenhuma opção</li>}
          {opcoes.map((o, i) => (
            <li
              key={o.valor}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.valor === valor}
              className={i === ativo ? 'ativo' : undefined}
              onPointerEnter={() => setAtivo(i)}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => escolher(i)}
            >
              {o.rotulo}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
