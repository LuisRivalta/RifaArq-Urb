import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { parseNumeros } from '../lib/numeros'

const MAX_BYTES = 5 * 1024 * 1024

type Props = {
  vendedores: { id: number; nome: string }[]
  onRegistrado: () => void
}

export function RegistroVenda({ vendedores, onRegistrado }: Props) {
  const [vendedorId, setVendedorId] = useState('')
  const [comprador, setComprador] = useState('')
  const [numeros, setNumeros] = useState('')
  const [dinheiro, setDinheiro] = useState(false)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [chaveArquivo, setChaveArquivo] = useState(0) // remonta o input para limpar o arquivo
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [enviando, setEnviando] = useState(false)

  const falha = (texto: string) => setMsg({ ok: false, texto })

  function alternarDinheiro(marcado: boolean) {
    setDinheiro(marcado)
    if (marcado) {
      setArquivo(null)
      setChaveArquivo((k) => k + 1)
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (!vendedorId) return falha('Escolha o vendedor.')
    if (!comprador.trim()) return falha('Informe o comprador.')
    const p = parseNumeros(numeros)
    if (!p.ok) return falha(p.erro)
    if (!dinheiro) {
      if (!arquivo) return falha('Anexe o comprovante')
      if (arquivo.size > MAX_BYTES) return falha('O comprovante deve ter no máximo 5 MB.')
      if (!arquivo.type.startsWith('image/') && arquivo.type !== 'application/pdf')
        return falha('O comprovante deve ser imagem ou PDF.')
    }

    setEnviando(true)
    let path: string | null = null
    try {
      if (!dinheiro && arquivo) {
        const ext = arquivo.name.split('.').pop()?.toLowerCase() || 'bin'
        path = `${crypto.randomUUID()}.${ext}`
        const up = await supabase.storage.from('comprovantes').upload(path, arquivo)
        if (up.error) {
          path = null
          return falha(`Falha ao enviar o comprovante: ${up.error.message}`)
        }
      }
      const { error } = await supabase.rpc('registrar_venda', {
        p_numeros: p.numeros,
        p_vendedor_id: Number(vendedorId),
        p_comprador: comprador.trim(),
        p_pagamento: dinheiro ? 'dinheiro' : 'pix',
        p_comprovante_path: path,
      })
      if (error) {
        if (path) await supabase.storage.from('comprovantes').remove([path])
        return falha(error.message)
      }
      setMsg({ ok: true, texto: `Registrado: números ${p.numeros.join(', ')}` })
      setComprador('')
      setNumeros('')
      setDinheiro(false)
      setArquivo(null)
      setChaveArquivo((k) => k + 1)
      onRegistrado()
    } catch (err) {
      if (path) await supabase.storage.from('comprovantes').remove([path]).catch(() => {})
      falha(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="form" onSubmit={enviar}>
      <label>
        Vendedor
        <select value={vendedorId} onChange={(e) => setVendedorId(e.target.value)}>
          <option value="">Selecione…</option>
          {vendedores.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nome}
            </option>
          ))}
        </select>
      </label>
      <label>
        Comprador
        <input value={comprador} onChange={(e) => setComprador(e.target.value)} />
      </label>
      <label>
        Números
        <input value={numeros} onChange={(e) => setNumeros(e.target.value)} placeholder="ex.: 2, 5, 24" />
      </label>
      <label className="linha">
        <input type="checkbox" checked={dinheiro} onChange={(e) => alternarDinheiro(e.target.checked)} />
        Pagamento em dinheiro
      </label>
      <div className={dinheiro ? 'bloqueado' : undefined}>
        <label>
          Comprovante (imagem ou PDF, até 5 MB)
          <input
            key={chaveArquivo}
            type="file"
            accept="image/*,application/pdf"
            disabled={dinheiro}
            onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
          />
        </label>
      </div>
      <button type="submit" disabled={enviando}>
        {enviando ? 'Registrando…' : 'Registrar venda'}
      </button>
      {msg && (
        <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'ok' : 'aviso'}>
          {msg.texto}
        </p>
      )}
    </form>
  )
}
