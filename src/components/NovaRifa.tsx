import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export function NovaRifa({ onCancelar }: { onCancelar: () => void }) {
  const [nome, setNome] = useState('')
  const [total, setTotal] = useState('100')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function criar(e: FormEvent) {
    e.preventDefault()
    const n = Number(total)
    if (!nome.trim()) return setErro('Informe o nome da rifa.')
    if (!Number.isInteger(n) || n < 1 || n > 10000) return setErro('A quantidade deve ser um número inteiro de 1 a 10000.')
    setErro('')
    setEnviando(true)
    try {
      const { data, error } = await supabase.rpc('criar_rifa', { p_nome: nome.trim(), p_total: n })
      if (error || !data) return setErro('Não foi possível criar a rifa. Tente novamente.')
      window.location.hash = `#/r/${data}/admin`
    } catch {
      setErro('Não foi possível criar a rifa. Tente novamente.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="form" onSubmit={criar}>
      <h2>Nova rifa</h2>
      <label>
        Nome da rifa
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} required />
      </label>
      <label>
        Quantidade de números
        <input type="number" min={1} max={10000} step={1} value={total} onChange={(e) => setTotal(e.target.value)} required />
      </label>
      <div className="topo-acoes">
        <button type="button" className="secundario" onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="primario" disabled={enviando}>Criar rifa</button>
      </div>
      {erro && <p role="alert" className="aviso">{erro}</p>}
    </form>
  )
}
