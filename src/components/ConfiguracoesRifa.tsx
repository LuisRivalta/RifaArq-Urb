import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

type Item = { id?: number; ordem?: number; descricao: string; sorteado: boolean }
type Props = { rifaId: string; codigo: string; nome: string; total: number; onMudou: () => void }

export function ConfiguracoesRifa({ rifaId, codigo, nome, total, onMudou }: Props) {
  const [nomeEd, setNomeEd] = useState(nome)
  const [totalEd, setTotalEd] = useState(String(total))
  const [msgDados, setMsgDados] = useState<{ ok: boolean; texto: string } | null>(null)

  const [premios, setPremios] = useState<Item[]>([])
  const [originais, setOriginais] = useState<Item[]>([])
  const [msgPremios, setMsgPremios] = useState<{ ok: boolean; texto: string } | null>(null)

  const [semRanking, setSemRanking] = useState(true)
  const [ranking, setRanking] = useState<string[]>([])
  const [msgRanking, setMsgRanking] = useState<{ ok: boolean; texto: string } | null>(null)

  const [copiado, setCopiado] = useState(false)
  const [confirmacao, setConfirmacao] = useState('')
  const [msgExcluir, setMsgExcluir] = useState('')
  const [excluindo, setExcluindo] = useState(false)

  const link = `${window.location.origin}${window.location.pathname}#/r/${codigo}`

  const carregar = useCallback(async () => {
    const [p, s, r] = await Promise.all([
      supabase.from('premios').select('id, ordem, descricao').eq('rifa_id', rifaId).order('ordem'),
      supabase.from('sorteios').select('premio_id').eq('rifa_id', rifaId),
      supabase.from('premios_ranking').select('posicao, descricao').eq('rifa_id', rifaId).order('posicao'),
    ])
    const falha = p.error ?? s.error ?? r.error
    if (falha) return setMsgPremios({ ok: false, texto: 'Não foi possível carregar: ' + falha.message })
    const sorteados = new Set(((s.data as { premio_id: number }[] | null) ?? []).map((x) => x.premio_id))
    const itens = ((p.data as { id: number; ordem: number; descricao: string }[] | null) ?? []).map((x) => ({
      id: x.id,
      ordem: x.ordem,
      descricao: x.descricao,
      sorteado: sorteados.has(x.id),
    }))
    setPremios(itens)
    setOriginais(itens)
    const rk = ((r.data as { descricao: string }[] | null) ?? []).map((x) => x.descricao)
    setRanking(rk)
    setSemRanking(rk.length === 0)
  }, [rifaId])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function salvarDados(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.rpc('atualizar_rifa', { p_rifa: rifaId, p_nome: nomeEd, p_total: Number(totalEd) })
    if (error) return setMsgDados({ ok: false, texto: error.message })
    setMsgDados({ ok: true, texto: 'Dados salvos.' })
    onMudou()
  }

  function mover(i: number, d: -1 | 1) {
    const n = [...premios]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    setPremios(n)
  }

  // Sorteados ficam sempre no topo e não mudam de ordem; os demais são renumerados depois deles
  // em duas fases (ordem provisória alta, depois a final) para não esbarrar no unique(rifa_id, ordem).
  async function salvarPremios() {
    if (premios.some((p) => !p.descricao.trim())) return setMsgPremios({ ok: false, texto: 'Preencha a descrição de todos os prêmios.' })
    const sorteados = premios.filter((p) => p.sorteado)
    const livres = premios.filter((p) => !p.sorteado)
    const ids = new Set(premios.map((p) => p.id))
    const removidos = originais.filter((o) => !ids.has(o.id))
    const base = Math.max(0, ...sorteados.map((p) => p.ordem ?? 0))
    const passos: (() => PromiseLike<{ error: { message: string } | null }>)[] = [
      ...removidos.map((o) => () => supabase.from('premios').delete().eq('id', o.id!)),
      ...sorteados.map((p) => () => supabase.from('premios').update({ descricao: p.descricao.trim() }).eq('id', p.id!)),
      ...livres.filter((p) => p.id).map((p, i) => () => supabase.from('premios').update({ ordem: 100000 + i }).eq('id', p.id!)),
      ...livres.map((p, i) => () =>
        p.id
          ? supabase.from('premios').update({ ordem: base + i + 1, descricao: p.descricao.trim() }).eq('id', p.id)
          : supabase.from('premios').insert({ rifa_id: rifaId, ordem: base + i + 1, descricao: p.descricao.trim() }),
      ),
    ]
    for (const passo of passos) {
      const { error } = await passo()
      if (error) {
        setMsgPremios({ ok: false, texto: error.message })
        return carregar()
      }
    }
    setMsgPremios({ ok: true, texto: 'Prêmios salvos.' })
    carregar()
  }

  async function salvarRanking() {
    const lista = semRanking ? [] : ranking
    if (lista.some((d) => !d.trim())) return setMsgRanking({ ok: false, texto: 'Preencha a descrição de todas as posições.' })
    const del = await supabase.from('premios_ranking').delete().eq('rifa_id', rifaId)
    if (del.error) return setMsgRanking({ ok: false, texto: del.error.message })
    if (lista.length) {
      const ins = await supabase
        .from('premios_ranking')
        .insert(lista.map((d, i) => ({ rifa_id: rifaId, posicao: i + 1, descricao: d.trim() })))
      if (ins.error) return setMsgRanking({ ok: false, texto: ins.error.message })
    }
    setMsgRanking({ ok: true, texto: 'Premiação do ranking salva.' })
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
    if (confirmacao !== nome) return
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
          <input value={nomeEd} onChange={(e) => setNomeEd(e.target.value)} />
        </label>
        <label>
          Quantidade de números
          <input type="number" min={1} value={totalEd} onChange={(e) => setTotalEd(e.target.value)} />
        </label>
        <Msg m={msgDados} />
        <div><button type="submit" className="primario">Salvar dados</button></div>
      </form>

      <div className="bloco">
        <h3>Prêmios do sorteio</h3>
        {premios.length === 0 && <p className="vazio-texto">Nenhum prêmio cadastrado</p>}
        <ol className="lista" aria-label="Prêmios do sorteio">
          {premios.map((p, i) => (
            <li key={p.id ?? `novo-${i}`} className="form linha">
              <label>
                {i + 1}º prêmio
                <input value={p.descricao} onChange={(e) => setPremios(premios.map((x, j) => (j === i ? { ...x, descricao: e.target.value } : x)))} />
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
        <div><button type="button" className="primario" onClick={salvarPremios}>Salvar prêmios</button></div>
      </div>

      <div className="bloco">
        <h3>Premiação do ranking</h3>
        <label className="linha">
          <input type="checkbox" checked={semRanking} onChange={(e) => setSemRanking(e.target.checked)} /> Sem premiação
        </label>
        {!semRanking && (
          <>
            <ol className="lista" aria-label="Premiação do ranking">
              {ranking.map((d, i) => (
                <li key={i}>
                  <label>
                    {i + 1}º lugar
                    <input value={d} onChange={(e) => setRanking(ranking.map((x, j) => (j === i ? e.target.value : x)))} />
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
        <div><button type="button" className="primario" onClick={salvarRanking}>Salvar premiação</button></div>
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
          <button type="submit" className="secundario" disabled={confirmacao !== nome || excluindo}>Excluir rifa</button>
        </div>
      </form>
    </section>
  )
}
