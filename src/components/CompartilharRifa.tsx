import { useState } from 'react'
import { gerarImagemRifa } from '../lib/imagemRifa'

export function CompartilharRifa({ vendidos }: { vendidos: Set<number> }) {
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [copiado, setCopiado] = useState(false)

  async function compartilhar() {
    setGerando(true)
    setErro('')
    setBlob(null)
    setCopiado(false)
    try {
      const b = await gerarImagemRifa(vendidos)
      const nome = `lote-da-sorte-${new Date().toLocaleDateString('sv-SE')}.png`
      const file = new File([b], nome, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Lote da Sorte', text: 'Números da rifa — os coloridos ainda estão livres!' })
      } else {
        const url = URL.createObjectURL(b)
        const a = document.createElement('a')
        a.href = url
        a.download = nome
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        if (typeof navigator.clipboard?.write === 'function' && typeof ClipboardItem !== 'undefined') setBlob(b)
      }
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setErro('Não foi possível gerar a imagem. Tente de novo.')
    } finally {
      setGerando(false)
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob! })])
      setCopiado(true)
    } catch {
      setErro('Não foi possível copiar a imagem.')
    }
  }

  return (
    <div className="compartilhar">
      <button type="button" className="secundario" onClick={compartilhar} disabled={gerando} aria-busy={gerando}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
          <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
        </svg>
        {gerando ? 'Gerando…' : 'Compartilhar'}
      </button>
      {blob && (
        <button type="button" className="secundario discreto" onClick={copiar}>
          {copiado ? 'Imagem copiada' : 'Copiar imagem'}
        </button>
      )}
      {erro && <p role="alert" className="aviso">{erro}</p>}
    </div>
  )
}
