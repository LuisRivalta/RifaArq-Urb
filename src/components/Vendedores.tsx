import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

export function Vendedores({
  rifaId,
  vendedores,
  onMudou,
}: {
  rifaId: string
  vendedores: { id: number; nome: string }[]
  onMudou: () => void
}) {
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState('')

  async function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    const { error } = await supabase.from('vendedores').insert({ rifa_id: rifaId, nome: nome.trim() })
    if (error) {
      setErro(error.code === '23505' ? 'Já existe um vendedor com esse nome' : error.message)
      return
    }
    setErro('')
    setNome('')
    onMudou()
  }

  async function renomear(v: { id: number; nome: string }) {
    const novo = window.prompt(`Novo nome para ${v.nome}:`, v.nome)?.trim()
    if (!novo || novo === v.nome) return
    const { error } = await supabase.from('vendedores').update({ nome: novo }).eq('id', v.id)
    if (error) return setErro(error.code === '23505' ? 'Já existe um vendedor com esse nome' : error.message)
    setErro('')
    onMudou()
  }

  return (
    <section>
      <form className="form linha" onSubmit={adicionar}>
        <label>
          Novo vendedor
          <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} />
        </label>
        <button type="submit" className="primario">Adicionar</button>
      </form>
      {erro && (
        <p role="alert" className="aviso">
          {erro}
        </p>
      )}
      <ul className="lista">
        {vendedores.map((v) => (
          <li key={v.id} className="topo">
            <span>{v.nome}</span>
            <button type="button" className="secundario" onClick={() => renomear(v)} aria-label={`Editar nome de ${v.nome}`}>
              Editar nome
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
