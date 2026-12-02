import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { buscarTodas } from '../lib/buscarTodas'

type Props = { rifaId: string; total: number; valor: number[]; onChange: (numeros: number[]) => void; desabilitado?: boolean }

/** Botao + modal (<dialog>) com a grade de numeros; os ja vendidos ficam travados. */
export function EscolhaNumeros({ rifaId, total, valor, onChange, desabilitado }: Props) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const botao = useRef<HTMLButtonElement>(null)
  const [aberto, setAberto] = useState(false)
  const [vendidos, setVendidos] = useState<Set<number> | null>(null)
  const [erro, setErro] = useState('')
  const [marcados, setMarcados] = useState<Set<number>>(new Set())
  const pedido = useRef(0) // descarta resposta atrasada de uma abertura anterior

  useEffect(() => {
    const d = dialogo.current
    if (!d) return
    if (aberto && !d.open) {
      if (d.showModal) d.showModal()
      else d.setAttribute('open', '') // jsdom
    }
  }, [aberto])

  async function abrir() {
    setMarcados(new Set(valor))
    setVendidos(null)
    setErro('')
    setAberto(true)
    const meu = ++pedido.current
    const { data, error } = await buscarTodas((de, ate) =>
      supabase.from('vendas').select('numero').eq('rifa_id', rifaId).order('numero').range(de, ate),
    )
    if (meu !== pedido.current) return
    if (error) {
      setErro('Não foi possível carregar os números vendidos. O registro ainda confere no envio.')
      setVendidos(new Set())
      return
    }
    const v = new Set((data ?? []).map((x: { numero: number }) => x.numero))
    setVendidos(v)
    setMarcados((m) => new Set([...m].filter((n) => !v.has(n))))
  }

  function fechar() {
    pedido.current++
    const d = dialogo.current
    if (d?.open) {
      if (d.close) d.close()
      else d.removeAttribute('open')
    }
    setAberto(false)
    botao.current?.focus()
  }

  function alternar(n: number) {
    setMarcados((m) => {
      const novo = new Set(m)
      if (novo.has(n)) novo.delete(n)
      else novo.add(n)
      return novo
    })
  }

  return (
    <>
      <div
        className={valor.length ? 'escolha-acao' : 'escolha-acao vazio'}
        onClick={(e) => {
          if (!valor.length && !desabilitado && !botao.current?.contains(e.target as Node)) abrir()
        }}
      >
        <button type="button" ref={botao} className="secundario escolha-botao"
          onClick={abrir}
          disabled={desabilitado}
        >
          {valor.length ? 'Alterar números' : 'Escolher números'}
        </button>
        {!valor.length && <p className="vazio-texto">Nenhum número escolhido</p>}
      </div>
      <dialog
        ref={dialogo}
        className="modal"
        aria-labelledby="escolha-titulo"
        onClick={(e) => e.target === e.currentTarget && fechar()}
        onCancel={(e) => {
          e.preventDefault()
          fechar()
        }}
      >
        {aberto && (
          <div className="modal-corpo">
            <header className="modal-topo">
              <h2 id="escolha-titulo">Escolher números</h2>
              <button type="button" className="fechar" aria-label="Fechar" onClick={fechar}>
                ×
              </button>
            </header>
            {erro && (
              <p role="alert" className="aviso">
                {erro}
              </p>
            )}
            {vendidos === null ? (
              <p>Carregando…</p>
            ) : (
              <div className="escolha-rolagem">
              <fieldset className="escolha">
                <legend className="sr">Números de 1 a {total}</legend>
                {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
                  const vendido = vendidos.has(n)
                  return (
                    <label key={n} className={vendido ? 'vendido' : undefined} title={vendido ? 'vendido' : undefined}>
                      <input
                        type="checkbox"
                        checked={marcados.has(n)}
                        disabled={vendido}
                        onChange={() => alternar(n)}
                      />
                      <span>{n}</span>
                      {vendido && <span className="sr"> vendido</span>}
                    </label>
                  )
                })}
              </fieldset>
              </div>
            )}
            <footer className="modal-rodape">
              <span className="contador" aria-live="polite">
                {marcados.size} selecionado(s)
              </span>
              <button type="button" className="secundario" onClick={() => setMarcados(new Set())}>
                Limpar
              </button>
              <button
                type="button"
                className="primario"
                onClick={() => {
                  onChange([...marcados].sort((a, b) => a - b))
                  fechar()
                }}
              >
                Confirmar
              </button>
            </footer>
          </div>
        )}
      </dialog>
    </>
  )
}
