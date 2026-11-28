import { useEffect, useState } from 'react'
import { gerarImagemRifa } from '../lib/imagemRifa'

export function CompartilharRifa({ nome, total, vendidos }: { nome: string; total: number; vendidos: Set<number> | null }) {
  const [file, setFile] = useState<File | null>(null)
  const [erro, setErro] = useState('')
  const [podeCopiar, setPodeCopiar] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const [falhou, setFalhou] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  // Gera antes do clique: no iOS o share precisa sair direto do gesto, sem await no meio.
  useEffect(() => {
    setFile(null)
    setErro('')
    setFalhou(false)
    if (!vendidos) return
    let vivo = true
    const id = setTimeout(() => {
      gerarImagemRifa(nome, total, vendidos)
        .then((b) => {
          if (vivo) setFile(new File([b], `lote-da-sorte-${new Date().toLocaleDateString('sv-SE')}.png`, { type: 'image/png' }))
        })
        .catch(() => {
          if (!vivo) return
          setFalhou(true)
          setErro('Não foi possível gerar a imagem.')
        })
    }, 200)
    return () => {
      vivo = false
      clearTimeout(id)
    }
  }, [nome, total, vendidos, tentativa])

  function baixar(f: File) {
    const url = URL.createObjectURL(f)
    const a = document.createElement('a')
    a.href = url
    a.download = f.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setPodeCopiar(typeof navigator.clipboard?.write === 'function' && typeof ClipboardItem !== 'undefined')
  }

  function compartilhar() {
    if (falhou) return setTentativa((t) => t + 1)
    if (!file) return
    setErro('')
    setCopiado(false)
    if (navigator.canShare?.({ files: [file] })) {
      navigator
        .share({ files: [file], title: 'Lote da Sorte', text: 'Números da rifa — os coloridos ainda estão livres!' })
        .catch((e: Error) => e?.name !== 'AbortError' && baixar(file))
    } else baixar(file)
  }

  async function copiar() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file! })])
      setCopiado(true)
    } catch {
      setErro('Não foi possível copiar a imagem.')
    }
  }

  const pronto = !!file
  return (
    <div className="compartilhar">
      <button type="button" className="secundario" onClick={compartilhar} disabled={!pronto && !falhou} aria-busy={!pronto && !falhou && !!vendidos}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
          <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
        </svg>
        {falhou ? 'Tentar de novo' : pronto || !vendidos ? 'Compartilhar' : 'Gerando…'}
      </button>
      {podeCopiar && file && (
        <button type="button" className="secundario discreto" onClick={copiar}>
          {copiado ? 'Imagem copiada' : 'Copiar imagem'}
        </button>
      )}
      {erro && <p role="alert" className="aviso">{erro}</p>}
    </div>
  )
}
