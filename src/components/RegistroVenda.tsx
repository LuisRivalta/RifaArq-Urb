import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Seletor } from './Seletor'
import { EscolhaNumeros } from './EscolhaNumeros'

import { validarComprovante } from '../lib/comprovante'

type Props = {
  rifaId: string
  total: number
  encerrada?: boolean
  vendedores: { id: number; nome: string }[]
  onRegistrado: () => void
  /** Venda recusada pelo banco (ex.: rifa encerrada noutra aba): quem usa recarrega o estado da rifa. */
  onFalhou?: () => void
}

export function RegistroVenda({ rifaId, total, encerrada, vendedores, onRegistrado, onFalhou }: Props) {
  const [vendedorId, setVendedorId] = useState('')
  const [comprador, setComprador] = useState('')
  const [numeros, setNumeros] = useState<number[]>([])
  const [dinheiro, setDinheiro] = useState(false)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [chaveArquivo, setChaveArquivo] = useState(0) // remonta o input para limpar o arquivo
  const [arrastando, setArrastando] = useState(false)
  const [previa, setPrevia] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [focoChip, setFocoChip] = useState<number | null>(null)
  const campoNumeros = useRef<HTMLDivElement>(null)
  const caixaMsg = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    // no celular a mensagem fica longe do botao da barra fixa
    if (msg && window.matchMedia?.('(max-width: 899px)').matches) caixaMsg.current?.scrollIntoView?.({ block: 'center' })
  }, [msg])

  useEffect(() => {
    if (focoChip === null) return
    const c = campoNumeros.current
    const alvo = c?.querySelectorAll<HTMLButtonElement>('.chips button')[focoChip] ?? c?.querySelector<HTMLButtonElement>('button.escolha-botao')
    alvo?.focus()
    setFocoChip(null)
  }, [focoChip])

  const falha = (texto: string) => setMsg({ ok: false, texto })
  const vendedor = vendedores.find((v) => String(v.id) === vendedorId)

  useEffect(() => {
    if (!arquivo?.type.startsWith('image/') || !URL.createObjectURL) return setPrevia(null)
    const url = URL.createObjectURL(arquivo)
    setPrevia(url)
    return () => URL.revokeObjectURL(url)
  }, [arquivo])

  async function escolherArquivo(f: File | null) {
    setArquivo(f)
    const r = f && (await validarComprovante(f))
    if (r && !r.ok) falha(r.erro)
    else setMsg(null)
  }

  function limparArquivo() {
    setArquivo(null)
    setChaveArquivo((k) => k + 1)
  }

  function alternarDinheiro(marcado: boolean) {
    setDinheiro(marcado)
    if (marcado) limparArquivo()
  }

  function soltar(e: DragEvent) {
    e.preventDefault()
    setArrastando(false)
    if (!dinheiro && e.dataTransfer.files[0]) escolherArquivo(e.dataTransfer.files[0])
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (enviando || encerrada) return
    setMsg(null)
    if (!vendedorId) return falha('Escolha o vendedor.')
    if (!comprador.trim()) return falha('Informe o comprador.')
    if (numeros.length === 0) return falha('Escolha ao menos um número.')
    let comp: { tipo: string; ext: string } | null = null
    if (!dinheiro) {
      if (!arquivo) return falha('Anexe o comprovante')
      const r = await validarComprovante(arquivo)
      if (!r.ok) return falha(r.erro)
      comp = r
    }

    setEnviando(true)
    let path: string | null = null
    try {
      if (comp && arquivo) {
        path = `${rifaId}/${crypto.randomUUID()}.${comp.ext}`
        const up = await supabase.storage
          .from('comprovantes')
          .upload(path, arquivo, { contentType: comp.tipo, upsert: false })
        if (up.error) {
          path = null
          return falha(`Falha ao enviar o comprovante: ${up.error.message}`)
        }
      }
      const { error } = await supabase.rpc('registrar_venda', {
        p_rifa: rifaId,
        p_numeros: numeros,
        p_vendedor_id: Number(vendedorId),
        p_comprador: comprador.trim(),
        p_pagamento: dinheiro ? 'dinheiro' : 'pix',
        p_comprovante_path: path,
      })
      if (error) {
        if (path) await supabase.storage.from('comprovantes').remove([path])
        onFalhou?.()
        return falha(error.message)
      }
      setMsg({ ok: true, texto: `Registrado: números ${numeros.join(', ')}` })
      setComprador('')
      setNumeros([])
      setDinheiro(false)
      limparArquivo()
      onRegistrado()
    } catch (err) {
      if (path) await supabase.storage.from('comprovantes').remove([path]).catch(() => {})
      falha(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setEnviando(false)
    }
  }

  const qtd = numeros.length ? `${numeros.length} número${numeros.length > 1 ? 's' : ''}` : 'Nenhum número'
  const pagamento = dinheiro ? 'Dinheiro' : 'Pix'

  return (
    <form className="registro" onSubmit={enviar}>
      <div className="registro-principal">
        {encerrada && <p role="status" className="aviso">Rifa encerrada: o sorteio já começou e não aceita novas vendas.</p>}
        <div className="cartao">
          <section className="bloco">
            <h3>Quem vendeu e quem comprou</h3>
            <div className="dois">
              <Seletor
                rotulo="Vendedor"
                valor={vendedorId}
                onChange={setVendedorId}
                opcoes={vendedores.map((v) => ({ valor: String(v.id), rotulo: v.nome }))}
              />
              <label>
                Comprador
                <input value={comprador} onChange={(e) => setComprador(e.target.value)} autoComplete="off" maxLength={120} />
              </label>
            </div>
          </section>

          <section className="bloco" ref={campoNumeros}>
            <h3>Números</h3>
            {numeros.length > 0 ? (
              <ul className="chips" aria-label="Números escolhidos">
                {numeros.map((n, i) => (
                  <li key={n}>
                    {n}
                    <button
                      type="button"
                      aria-label={`Remover ${n}`}
                      onClick={() => {
                        setNumeros((ns) => ns.filter((x) => x !== n))
                        setFocoChip(i)
                      }}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <EscolhaNumeros rifaId={rifaId} total={total} valor={numeros} onChange={setNumeros} desabilitado={encerrada} />
          </section>

          <section className="bloco">
            <h3 id="pagamento-titulo">Pagamento</h3>
            <div className="seg" role="radiogroup" aria-labelledby="pagamento-titulo">
              <label>
                <input type="radio" name="pagamento" checked={!dinheiro} onChange={() => alternarDinheiro(false)} />
                Pix
              </label>
              <label>
                <input type="radio" name="pagamento" checked={dinheiro} onChange={() => alternarDinheiro(true)} />
                Dinheiro
              </label>
            </div>
            <div className={dinheiro ? 'bloqueado' : undefined}>
              <label
                className={`zona${arrastando ? ' arrastando' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (!dinheiro) setArrastando(true)
                }}
                onDragLeave={() => setArrastando(false)}
                onDrop={soltar}
              >
                Comprovante (foto ou PDF, até 5 MB)
                <input
                  key={chaveArquivo}
                  type="file"
                  className="sr"
                  accept=".jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
                  disabled={dinheiro}
                  onChange={(e) => escolherArquivo(e.target.files?.[0] ?? null)}
                />
                {previa && <img src={previa} alt="" className="previa" />}
                <span className="zona-texto">
                  {dinheiro
                    ? 'Não precisa: pagamento em dinheiro'
                    : arquivo
                      ? arquivo.name
                      : 'Arraste o arquivo aqui ou toque para escolher'}
                </span>
              </label>
            </div>
          </section>
        </div>
        {msg && (
          <p ref={caixaMsg} role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'ok' : 'aviso'}>
            {msg.texto}
          </p>
        )}
      </div>

      <aside className="recibo">
        <h2>Resumo</h2>
        <p className="recibo-sub">Confira antes de registrar</p>
        <dl className="resumo">
          <dt>Vendedor</dt>
          <dd>{vendedor?.nome ?? '—'}</dd>
          <dt>Comprador</dt>
          <dd>{comprador.trim() || '—'}</dd>
          <dt>Números</dt>
          <dd>{numeros.length ? numeros.join(', ') : '—'}</dd>
          <dt>Pagamento</dt>
          <dd>{pagamento}</dd>
        </dl>
        <p className="recibo-total">{qtd}</p>
        <button type="submit" className="primario" disabled={enviando || encerrada}>
          {enviando ? 'Registrando…' : 'Registrar venda'}
        </button>
      </aside>

      <div className="barra">
        <p>
          <b>
            {vendedor?.nome ?? 'Vendedor'} → {comprador.trim() || 'Comprador'}
          </b>
          <span>
            {qtd} · {pagamento}
          </span>
        </p>
        <button type="submit" className="primario" disabled={enviando || encerrada}>
          {enviando ? 'Registrando…' : 'Registrar'}
        </button>
      </div>
    </form>
  )
}
