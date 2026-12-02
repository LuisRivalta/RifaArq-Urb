import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'

const rifa = {
  id: '1',
  codigo: 'natal-abc',
  nome: 'Rifa de Natal Arq & Urb',
  total: 50,
  encerrada: true,
  vendidos: [3, 7],
  ranking: [{ vendedor: 'Ana', quantidade: 2 }],
  premios: [
    { ordem: 2, descricao: 'Vale-presente', numero: null, vendedor: null },
    { ordem: 1, descricao: 'Cesta de Natal', numero: 7, vendedor: 'Ana' },
  ],
  premios_ranking: [{ posicao: 1, descricao: 'R$ 50' }],
  preco_centavos: 1000,
  data_sorteio: '2026-12-20',
  como_comprar: 'Fale com quem te mandou o link.',
}
const rpc = vi.fn((..._a: unknown[]) => Promise.resolve({ data: rifa as unknown, error: null }))
vi.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }))

const gerar = vi.fn((..._a: unknown[]) => Promise.resolve(new Blob(['x'])))
const animar = vi.fn((..._a: unknown[]) => Promise.resolve(() => {}))
vi.mock('../lib/animacaoSorteio', () => ({ animarSorteio: (...a: unknown[]) => animar(...a) }))

vi.mock('../lib/imagemRifa', () => ({ gerarImagemRifa: (...a: unknown[]) => gerar(...a) }))

import Publica from './Publica'

describe('Publica', () => {
  it('mostra preço, data do sorteio e como comprar', async () => {
    rpc.mockResolvedValueOnce({ data: { ...rifa, encerrada: false }, error: null })
    render(<Publica codigo="natal-abc" />)
    expect(await screen.findByText('R$ 10,00')).toBeInTheDocument()
    expect(screen.getByText('20 de dezembro')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Como comprar' })).toHaveTextContent('Fale com quem te mandou o link.')
  })
  it('mostra de forma discreta o resultado anterior ao último reset', async () => {
    const h = (resetado_em: string, ordem: number, numero: number) => ({ resetado_em, ordem, descricao: 'Cesta', numero })
    rpc.mockResolvedValueOnce({
      data: { ...rifa, sorteios_anteriores: [h('2026-12-20T15:00:00Z', 1, 12), h('2026-12-19T15:00:00Z', 1, 3)] },
      error: null,
    })
    render(<Publica codigo="natal-abc" />)
    const p = await screen.findByText(/Sorteio refeito em/)
    expect(p).toHaveTextContent('resultado anterior: 1º Cesta: nº 12')
    expect(p).not.toHaveTextContent('nº 3')
  })

  it('carrega a rifa pelo código, com nome como título e total da rifa', async () => {
    render(<Publica codigo="natal-abc" />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Rifa de Natal Arq & Urb' })).toBeInTheDocument()
    expect(rpc).toHaveBeenCalledWith('rifa_publica', { p_codigo: 'natal-abc' })
    expect(document.title).toBe('Rifa de Natal Arq & Urb')
    expect(screen.getByText('2 / 50 vendidos')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem', { name: /^Número/ })).toHaveLength(50)
  })
  it('prêmios em ordem; sorteado mostra número e vendedor, nunca comprador', async () => {
    render(<Publica codigo="natal-abc" />)
    const secao = await screen.findByRole('region', { name: 'Prêmios' })
    const itens = within(secao).getAllByRole('listitem')
    expect(itens[0]).toHaveTextContent('1º Cesta de Natal')
    expect(itens[0]).toHaveTextContent('Nº 7 · vendido por Ana')
    expect(itens[1]).toHaveTextContent('2º Vale-presente')
    expect(itens[1]).not.toHaveTextContent('Nº')
    expect(screen.queryByText(/comprador/i)).not.toBeInTheDocument()
  })
  it('pódio direto na página com prêmio por posição', async () => {
    render(<Publica codigo="natal-abc" />)
    expect(await screen.findByText('1º lugar, Ana, 2 números, prêmio: R$ 50')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ver ranking completo' })).not.toBeInTheDocument()
  })
  it('mais de 3 vendedores: ranking completo no modal', async () => {
    const ranking = ['Ana', 'Bia', 'Caio', 'Duda'].map((vendedor, i) => ({ vendedor, quantidade: 9 - i }))
    rpc.mockResolvedValue({ data: { ...rifa, ranking }, error: null })
    render(<Publica codigo="natal-abc" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Ver ranking completo' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Duda')
    rpc.mockResolvedValue({ data: rifa, error: null })
  })
  it('+N mostra todos os números livres', async () => {
    render(<Publica codigo="natal-abc" />)
    const lista = await screen.findByRole('list', { name: 'Alguns números livres' })
    expect(within(lista).getAllByRole('button')).toHaveLength(13)
    await userEvent.click(screen.getByRole('button', { name: 'Ver mais 36 números livres' }))
    expect(within(lista).getAllByRole('button')).toHaveLength(48)
  })
  it('convida a criar a própria rifa', async () => {
    render(<Publica codigo="natal-abc" />)
    expect(await screen.findByRole('link', { name: 'Criar minha rifa' })).toHaveAttribute('href', '#/entrar')
  })
  it('encerrada: grade recolhida, aviso do sorteio ao vivo e sem como comprar', async () => {
    render(<Publica codigo="natal-abc" />)
    expect(await screen.findByText('Ver todos os 50 números')).toBeInTheDocument()
    expect(screen.getByText('O sorteio aparece aqui ao vivo.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Como comprar' })).not.toBeInTheDocument()
    expect(screen.getByText(/ao vivo · atualizado/)).toBeInTheDocument()
  })
  it('acesso discreto à área do organizador da rifa', async () => {
    render(<Publica codigo="natal-abc" />)
    expect(await screen.findByRole('link', { name: 'Área do organizador' })).toHaveAttribute('href', '#/r/natal-abc/admin')
  })
  it('passa nome e total para a imagem', async () => {
    gerar.mockClear()
    render(<Publica codigo="natal-abc" />)
    await vi.waitFor(() => expect(gerar).toHaveBeenCalled())
    expect(gerar.mock.calls[0].slice(0, 2)).toEqual(['Rifa de Natal Arq & Urb', 50])
  })
  it('rifa inexistente mostra "Rifa não encontrada"', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null })
    render(<Publica codigo="nao-existe" />)
    expect(await screen.findByRole('heading', { name: 'Rifa não encontrada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Entrar/ })).toHaveAttribute('href', '#/entrar')
    expect(screen.queryByRole('button', { name: 'Ver ranking' })).not.toBeInTheDocument()
  })
  it('antes da primeira carga mostra Carregando… no título', () => {
    render(<Publica codigo="natal-abc" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Carregando…' })).toBeInTheDocument()
  })
  it('devolve o título anterior ao sair', async () => {
    document.title = 'Antes'
    const { unmount } = render(<Publica codigo="natal-abc" />)
    await vi.waitFor(() => expect(document.title).toBe('Rifa de Natal Arq & Urb'))
    unmount()
    expect(document.title).toBe('Antes')
  })
  it('sorteado sem vendedor não mostra "vendido por" vazio', async () => {
    rpc.mockResolvedValueOnce({
      data: { ...rifa, premios: [{ ordem: 1, descricao: 'Cesta', numero: 9, vendedor: null }] },
      error: null,
    })
    render(<Publica codigo="natal-abc" />)
    const secao = await screen.findByRole('region', { name: 'Prêmios' })
    expect(secao).toHaveTextContent('Nº 9')
    expect(secao).not.toHaveTextContent('vendido por')
  })
  it('polling sem mudança não regenera a imagem', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      gerar.mockClear()
      rpc.mockClear()
      render(<Publica codigo="natal-abc" />)
      await screen.findByText('2 / 50 vendidos')
      await act(() => vi.advanceTimersByTimeAsync(500))
      expect(gerar).toHaveBeenCalledTimes(1)
      await act(() => vi.advanceTimersByTimeAsync(31_000))
      expect(rpc.mock.calls.length).toBeGreaterThanOrEqual(2)
      expect(gerar).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
  it('ganhador novo numa atualização dispara a revelação; o já sorteado não', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      animar.mockClear()
      render(<Publica codigo="natal-abc" />)
      await screen.findByText('2 / 50 vendidos')
      expect(animar).not.toHaveBeenCalled()
      const premios = rifa.premios.map((p) => (p.ordem === 2 ? { ...p, numero: 3, vendedor: 'Ana' } : p))
      rpc.mockResolvedValue({ data: { ...rifa, premios }, error: null })
      await act(() => vi.advanceTimersByTimeAsync(16_000))
      expect(animar).toHaveBeenCalledTimes(1)
      expect(animar.mock.calls[0][0]).toMatchObject({ vencedor: 3, candidatos: [3], titulo: '2º prêmio · Vale-presente' })
    } finally {
      rpc.mockResolvedValue({ data: rifa, error: null })
      vi.useRealTimers()
    }
  })
  it('vários ganhadores novos de uma vez entram em fila e cada um é animado', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const base = { ...rifa, vendidos: [3, 7, 9], premios: [...rifa.premios, { ordem: 3, descricao: 'Vinho', numero: null, vendedor: null }] }
    try {
      animar.mockClear()
      rpc.mockResolvedValue({ data: base, error: null })
      render(<Publica codigo="natal-abc" />)
      await screen.findByText('3 / 50 vendidos')
      let soltar = () => {}
      animar.mockImplementationOnce(() => new Promise((ok) => (soltar = () => ok(() => {}))))
      const premios = base.premios.map((p) => (p.ordem === 2 ? { ...p, numero: 3 } : p.ordem === 3 ? { ...p, numero: 9 } : p))
      rpc.mockResolvedValue({ data: { ...base, premios }, error: null })
      await act(() => vi.advanceTimersByTimeAsync(16_000))
      expect(animar).toHaveBeenCalledTimes(1) // o segundo espera o primeiro terminar
      await act(async () => soltar())
      await act(() => vi.advanceTimersByTimeAsync(500))
      expect(animar).toHaveBeenCalledTimes(2)
      expect(animar.mock.calls[0][0]).toMatchObject({ vencedor: 3, candidatos: [3, 9] })
      expect(animar.mock.calls[1][0]).toMatchObject({ vencedor: 9, candidatos: [9] })
      await act(() => vi.advanceTimersByTimeAsync(16_000))
      expect(animar).toHaveBeenCalledTimes(2) // já vistos não repetem
    } finally {
      rpc.mockResolvedValue({ data: rifa, error: null })
      vi.useRealTimers()
    }
  })
})
