import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Item = { id?: number; descricao: string; sorteado: boolean }
type Props = { rifaId: string; codigo: string; nome: string; total: number; onMudou: () => void }

export function ConfiguracoesRifa({ rifaId, codigo, nome, total, onMudou }: Props) {
  const [nomeEd, setNomeEd] = useState(nome)
  const [totalEd, setTotalEd] = useState(String(total))
  const [msgDados, setMsgDados] = useState<{ ok: boolean; texto: string } | null>(null)
  const [preco, setPreco] = useState('')
  const [dataSorteio, setDataSorteio] = useState('')
  const [comoComprar, setComoComprar] = useState('')

  const [premios, setPremios] = useState<Item[]>([])
  const [carregado, setCarregado] = useState(false)
  const [msgPremios, setMsgPremios] = useState<{ ok: boolean; texto: string } | null>(null)

  const [semRanking, setSemRanking] = useState(true)
  const grupoPremiacao = useId()
  const [ranking, setRanking] = useState<string[]>([])
  const [msgRanking, setMsgRanking] = useState<{ ok: boolean; texto: string } | null>(null)

  const [copiado, setCopiado] = useState(false)
  const [confirmacao, setConfirmacao] = useState('')
  const [msgExcluir, setMsgExcluir] = useState('')
  const [excluindo, setExcluindo] = useState(false)

  const link = `${window.location.origin}${window.location.pathname}#/r/${codigo}`

  const carregar = useCallback(async () => {
    const [p, s, r, info] = await Promise.all([
      supabase.from('premios').select('id, ordem, descricao').eq('rifa_id', rifaId).order('ordem'),
      supabase.from('sorteios').select('premio_id').eq('rifa_id', rifaId),
      supabase.from('premios_ranking').select('posicao, descricao').eq('rifa_id', rifaId).order('posicao'),
      supabase.from('rifas').select('preco_centavos, data_sorteio, como_comprar').eq('id', rifaId).maybeSingle(),
    ])
    const i = info.data as { preco_centavos: number | null; data_sorteio: string | null; como_comprar: string | null } | null
    if (i) {
      setPreco(i.preco_centavos == null ? '' : (i.preco_centavos / 100).toFixed(2))
      setDataSorteio(i.data_sorteio ?? '')
      setComoComprar(i.como_comprar ?? '')
    }
    const falha = p.error ?? s.error ?? r.error ?? info.error
    setCarregado(false)
    if (falha) return setMsgPremios({ ok: false, texto: 'Não foi possível carregar: ' + falha.message })
    const sorteados = new Set(((s.data as { premio_id: number }[] | null) ?? []).map((x) => x.premio_id))
    const itens = ((p.data as { id: number; ordem: number; descricao: string }[] | null) ?? []).map((x) => ({
      id: x.id,
      descricao: x.descricao,
      sorteado: sorteados.has(x.id),
    }))
    setPremios(itens)
    setCarregado(true)
    const rk = ((r.data as { descricao: string }[] | null) ?? []).map((x) => x.descricao)
    setRanking(rk)
    setSemRanking(rk.length === 0)
  }, [rifaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function salvarDados(e: FormEvent) {
    e.preventDefault()
    const n = Number(totalEd)
    if (!nomeEd.trim()) return setMsgDados({ ok: false, texto: 'Informe o nome da rifa.' })
    if (totalEd.trim() === '' || !Number.isInteger(n) || n < 1 || n > 5000)
      return setMsgDados({ ok: false, texto: 'A quantidade deve ser um número inteiro de 1 a 5000.' })
    const centavos = preco.trim() === '' ? null : Math.round(Number(preco.replace(',', '.')) * 100)
    if (centavos != null && !(centavos >= 0)) return setMsgDados({ ok: false, texto: 'Informe um preço válido, por exemplo 10,00.' })
    try {
      const { error } = await supabase.rpc('atualizar_rifa', { p_rifa: rifaId, p_nome: nomeEd, p_total: n })
      if (error) return setMsgDados({ ok: false, texto: error.message })
    } catch {
      return setMsgDados({ ok: false, texto: 'Falha de conexão. Nada foi salvo; tente de novo.' })
    }
    onMudou() // nome e quantidade já valem, mesmo se a segunda parte falhar
    const parcial = 'Nome e quantidade salvos, mas preço, data e como comprar não. Tente salvar de novo.'
    try {
      const info = await supabase.rpc('salvar_info_rifa', {
        p_rifa: rifaId,
        p_preco_centavos: centavos,
        p_data_sorteio: dataSorteio || null,
        p_como_comprar: comoComprar,
      })
      if (info.error) return setMsgDados({ ok: false, texto: `${parcial} (${info.error.message})` })
    } catch {
      return setMsgDados({ ok: false, texto: parcial })
    }
    setMsgDados({ ok: true, texto: 'Dados salvos.' })
  }

  function mover(i: number, d: -1 | 1) {
    const n = [...premios]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    setPremios(n)
  }

  // Tudo numa transação no banco (salvar_premios / salvar_premiacao).
  async function salvarPremios() {
    if (premios.some((p) => !p.descricao.trim())) return setMsgPremios({ ok: false, texto: 'Preencha a descrição de todos os prêmios.' })
    const lista = premios.map((p) => (p.id ? { id: p.id, descricao: p.descricao.trim() } : { descricao: p.descricao.trim() }))
    const { error } = await supabase.rpc('salvar_premios', { p_rifa: rifaId, p_premios: lista })
    setMsgPremios(error ? { ok: false, texto: error.message } : { ok: true, texto: 'Prêmios salvos.' })
    carregar()
  }

  async function salvarRanking() {
    const lista = semRanking ? [] : ranking.map((d) => d.trim())
    if (lista.some((d) => !d)) return setMsgRanking({ ok: false, texto: 'Preencha a descrição de todas as posições.' })
    const { error } = await supabase.rpc('salvar_premiacao', { p_rifa: rifaId, p_itens: lista })
    setMsgRanking(error ? { ok: false, texto: error.message } : { ok: true, texto: 'Premiação do ranking salva.' })
    carregar()
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setCopiado(true)
    } catch {
      setCopiado(false)
    }
  }

  async function excluir(e: FormEvent) {
    e.preventDefault()
    if (confirmacao.trim() !== nome) return
    setExcluindo(true)
    const { data, error } = await supabase.rpc('excluir_rifa', { p_rifa: rifaId, p_confirmacao: confirmacao })
    if (error) {
      setExcluindo(false)
      return setMsgExcluir(error.message)
    }
    const paths = (data as string[] | null) ?? []
    let falhas = 0
    if (paths.length) {
      const r = await supabase.storage.from('comprovantes').remove(paths).catch(() => ({ data: null, error: true }))
      if (r.error) falhas = paths.length
      else falhas = paths.length - ((r.data as unknown[] | null)?.length ?? 0)
    }
    if (falhas) window.alert(`Rifa excluída. ${falhas} comprovante(s) não puderam ser apagados do armazenamento.`)
    window.location.hash = '#/painel'
  }

  const Msg = ({ m }: { m: { ok: boolean; texto: string } | null }) =>
    m && (
      <p role={m.ok ? 'status' : 'alert'} className={m.ok ? 'ok' : 'aviso'}>
        {m.texto}
      </p>
    )

  return (
    <section className="cartao">
      <form className="bloco" onSubmit={salvarDados}>
        <h3>Dados da rifa</h3>
        <label>
          Nome
          <input value={nomeEd} onChange={(e) => setNomeEd(e.target.value)} maxLength={80} />
        </label>
        <label>
          Quantidade de números
          <input type="number" min={1} max={5000} step={1} value={totalEd} onChange={(e) => setTotalEd(e.target.value)} />
        </label>
        <label>
          Preço por número (R$, opcional)
          <input inputMode="decimal" placeholder="10,00" value={preco} onChange={(e) => setPreco(e.target.value)} />
        </label>
        <label>
          Data do sorteio (opcional)
          <input type="date" value={dataSorteio} onChange={(e) => setDataSorteio(e.target.value)} />
        </label>
        <label>
          Como comprar (opcional)
          <textarea
            rows={3}
            maxLength={300}
            placeholder="Ex.: fale com quem te mandou o link ou chame no WhatsApp (16) 99999-9999"
            value={comoComprar}
            onChange={(e) => setComoComprar(e.target.value)}
          />
        </label>
        <Msg m={msgDados} />
        <div><button type="submit" className="primario" disabled={!carregado}>Salvar dados</button></div>
      </form>

      <div className="bloco">
        <h3>Prêmios do sorteio</h3>
        {premios.length === 0 && <p className="vazio-texto">Nenhum prêmio cadastrado</p>}
        <ol className="lista" aria-label="Prêmios do sorteio">
          {premios.map((p, i) => (
            <li key={p.id ?? `novo-${i}`} className="form linha">
              <label>
                {i + 1}º prêmio
                <input value={p.descricao} maxLength={120} onChange={(e) => setPremios(premios.map((x, j) => (j === i ? { ...x, descricao: e.target.value } : x)))} />
              </label>
              {p.sorteado && <span className="sub">Sorteado</span>}
              <button type="button" className="secundario" aria-label={`Subir ${i + 1}º prêmio`} disabled={p.sorteado || i === 0 || premios[i - 1].sorteado} onClick={() => mover(i, -1)}>↑</button>
              <button type="button" className="secundario" aria-label={`Descer ${i + 1}º prêmio`} disabled={p.sorteado || i === premios.length - 1} onClick={() => mover(i, 1)}>↓</button>
              <button type="button" className="secundario" aria-label={`Remover ${i + 1}º prêmio`} disabled={p.sorteado} onClick={() => setPremios(premios.filter((_, j) => j !== i))}>Remover</button>
            </li>
          ))}
        </ol>
        <div><button type="button" className="secundario" onClick={() => setPremios([...premios, { descricao: '', sorteado: false }])}>Adicionar prêmio</button></div>
        <Msg m={msgPremios} />
        <div><button type="button" className="primario" disabled={!carregado} onClick={salvarPremios}>Salvar prêmios</button></div>
      </div>

      <div className="bloco">
        <h3 id="premiacao-titulo">Premiação do ranking</h3>
        <div className="seg" role="radiogroup" aria-labelledby="premiacao-titulo">
          <label>
            <input type="radio" name={grupoPremiacao} checked={semRanking} onChange={() => setSemRanking(true)} />
            Sem premiação
          </label>
          <label>
            <input type="radio" name={grupoPremiacao} checked={!semRanking} onChange={() => setSemRanking(false)} />
            Com premiação
          </label>
        </div>
        {!semRanking && (
          <>
            <ol className="lista" aria-label="Premiação do ranking">
              {ranking.map((d, i) => (
                <li key={i}>
                  <label>
                    {i + 1}º lugar
                    <input value={d} maxLength={120} onChange={(e) => setRanking(ranking.map((x, j) => (j === i ? e.target.value : x)))} />
                  </label>
                </li>
              ))}
            </ol>
            <div className="topo-acoes">
              <button type="button" className="secundario" onClick={() => setRanking([...ranking, ''])}>Adicionar posição</button>
              {ranking.length > 0 && (
                <button type="button" className="secundario" onClick={() => setRanking(ranking.slice(0, -1))}>Remover última</button>
              )}
            </div>
          </>
        )}
        <Msg m={msgRanking} />
        <div><button type="button" className="primario" disabled={!carregado} onClick={salvarRanking}>Salvar premiação</button></div>
      </div>

      <div className="bloco">
        <h3>Link público</h3>
        <p><a href={`#/r/${codigo}`}>{link}</a></p>
        <div>
          <button type="button" className="secundario" onClick={copiar}>{copiado ? 'Copiado!' : 'Copiar link'}</button>
        </div>
      </div>

      <form className="bloco" onSubmit={excluir}>
        <h3>Excluir rifa</h3>
        <p className="vazio-texto">Apaga a rifa, as vendas, os sorteios e os comprovantes. Não dá para desfazer.</p>
        <label>
          Digite o nome da rifa para confirmar
          <input value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} />
        </label>
        {msgExcluir && <p role="alert" className="aviso">{msgExcluir}</p>}
        <div>
          <button type="submit" className="secundario" disabled={confirmacao.trim() !== nome || excluindo}>Excluir rifa</button>
        </div>
      </form>
    </section>
  )
}
