import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  premios: [] as unknown[],
  sorteios: [] as unknown[],
  vendas: [] as unknown[],
  erroSelect: null as { message: string } | null,
  rpc: vi.fn(),
  eqs: [] as unknown[],
}))
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: m.rpc,
    from: (t: string) => ({
      select: () => ({
        eq: (_c: string, v: unknown) => {
          m.eqs.push(v)
          const r = () => Promise.resolve({ data: t === 'premios' ? m.premios : t === 'sorteios' ? m.sorteios : m.vendas, error: m.erroSelect })
          return Object.assign(r(), { order: () => Object.assign(r(), { range: r }) })
        },
      }),
    }),
  },
}))

import { Sorteio } from './Sorteio'

const PREMIOS = [
  { id: 1, ordem: 1, descricao: 'Bicicleta' },
  { id: 2, ordem: 2, descricao: 'Cesta' },
]
const ganhou = (premio_id: number, numero: number) => ({ premio_id, vendas: { numero, comprador: 'Beto', vendedores: { nome: 'Ana' } } })

beforeEach(() => {
  m.premios = []
  m.sorteios = []
  m.vendas = []
  m.erroSelect = null
  m.eqs = []
  m.rpc.mockReset()
  vi.restoreAllMocks()
})

describe('Sorteio', () => {
  it('sem prêmios: dono vê pedido para cadastrar, colaborador vê aviso', async () => {
    const { unmount } = render(<Sorteio rifaId="r1" dono />)
    expect(await screen.findByText('Cadastre os prêmios nas Configurações')).toBeInTheDocument()
    unmount()
    render(<Sorteio rifaId="r1" dono={false} />)
    expect(await screen.findByText('O dono ainda não cadastrou os prêmios')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
    expect(m.eqs.every((v) => v === 'r1')).toBe(true)
  })

  it('todos os vendidos já ganharam: botão desabilitado e aviso', async () => {
    m.premios = PREMIOS
    m.vendas = [{ numero: 24 }]
    m.sorteios = [ganhou(1, 24)]
    render(<Sorteio rifaId="r1" dono />)
    expect(await screen.findByText('Não há mais números para sortear')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sortear próximo prêmio' })).toBeDisabled()
  })

  it('sem vendas: botão desabilitado e aviso', async () => {
    m.premios = PREMIOS
    render(<Sorteio rifaId="r1" dono />)
    expect(await screen.findByText('Nenhum número vendido ainda')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sortear próximo prêmio' })).toBeDisabled()
  })

  it('sorteio sequencial: confirma no modal, atualiza lista e o botão some quando todos saem', async () => {
    m.premios = PREMIOS
    m.vendas = [{ numero: 5 }, { numero: 24 }]
    const onSorteou = vi.fn()
    m.rpc.mockImplementationOnce(() => {
      m.sorteios = [ganhou(1, 24)]
      return Promise.resolve({ data: { premio: 'Bicicleta', ordem: 1, numero: 24, vendedor: 'Ana', comprador: 'Beto' }, error: null })
    })
    render(<Sorteio rifaId="r1" dono onSorteou={onSorteou} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sortear próximo prêmio' }))
    const modal = screen.getByRole('dialog')
    expect(modal).toHaveTextContent(/Realmente deseja realizar o sorteio.*1º prêmio \(Bicicleta\).*Após realizado/i)
    await userEvent.click(within(modal).getByRole('button', { name: 'Realizar sorteio' }))
    expect(m.rpc).toHaveBeenCalledWith('sortear_proximo', { p_rifa: 'r1' })
    const lista = screen.getByRole('list', { name: 'Prêmios' })
    expect(await within(lista).findByText(/Número 24/)).toBeInTheDocument()
    expect(within(lista).getAllByRole('listitem')[1]).toHaveTextContent('Aguardando sorteio')
    expect(screen.getByRole('status')).toHaveTextContent('24')
    expect(onSorteou).toHaveBeenCalled()

    m.rpc.mockImplementationOnce(() => {
      m.sorteios = [ganhou(1, 24), ganhou(2, 5)]
      return Promise.resolve({ data: { premio: 'Cesta', ordem: 2, numero: 5, vendedor: 'Ana', comprador: 'Beto' }, error: null })
    })
    await userEvent.click(screen.getByRole('button', { name: 'Sortear próximo prêmio' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Realizar sorteio' }))
    expect(await within(lista).findByText(/Número 5/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sortear próximo prêmio' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Resetar sorteio' })).toBeInTheDocument()
  })

  it('erro do banco é mostrado', async () => {
    m.premios = PREMIOS
    m.vendas = [{ numero: 5 }]
    m.rpc.mockResolvedValue({ data: null, error: { message: 'Todos os prêmios já foram sorteados' } })
    render(<Sorteio rifaId="r1" dono />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sortear próximo prêmio' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Realizar sorteio' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Todos os prêmios já foram sorteados')
  })

  it('cancelar a confirmação não sorteia; confirmar dispara uma única chamada', async () => {
    m.premios = PREMIOS
    m.vendas = [{ numero: 5 }]
    m.rpc.mockReturnValue(new Promise(() => {}))
    render(<Sorteio rifaId="r1" dono />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sortear próximo prêmio' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(m.rpc).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Sortear próximo prêmio' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Realizar sorteio' }))
    expect(m.rpc).toHaveBeenCalledTimes(1)
  })

  it('resetar sorteio: só aparece para dono quando já há sorteado, exige confirmação e reabre o botão', async () => {
    m.premios = [PREMIOS[0]]
    m.vendas = [{ numero: 24 }]
    m.sorteios = [ganhou(1, 24)]
    const onSorteou = vi.fn()
    const { unmount } = render(<Sorteio rifaId="r1" dono={false} onSorteou={onSorteou} />)
    expect(await screen.findByText(/Número 24/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Resetar sorteio' })).toBeNull()
    unmount()

    render(<Sorteio rifaId="r1" dono onSorteou={onSorteou} />)
    const botaoReset = await screen.findByRole('button', { name: 'Resetar sorteio' })
    expect(screen.queryByRole('button', { name: 'Sortear próximo prêmio' })).toBeNull()

    await userEvent.click(botaoReset)
    const modal = screen.getByRole('dialog')
    expect(modal).toHaveTextContent(/Realmente deseja resetar o sorteio/i)
    await userEvent.click(within(modal).getByRole('button', { name: 'Cancelar' }))
    expect(m.rpc).not.toHaveBeenCalled()

    m.rpc.mockImplementationOnce(() => {
      m.sorteios = []
      return Promise.resolve({ data: null, error: null })
    })
    await userEvent.click(screen.getByRole('button', { name: 'Resetar sorteio' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar reset' }))
    expect(m.rpc).toHaveBeenCalledWith('resetar_sorteio', { p_rifa: 'r1' })
    expect(await screen.findByRole('button', { name: 'Sortear próximo prêmio' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Resetar sorteio' })).toBeNull()
    expect(onSorteou).toHaveBeenCalled()
  })

  it('erro ao resetar sorteio é mostrado', async () => {
    m.premios = [PREMIOS[0]]
    m.vendas = [{ numero: 24 }]
    m.sorteios = [ganhou(1, 24)]
    m.rpc.mockResolvedValue({ data: null, error: { message: 'Só o dono da rifa pode fazer isso.' } })
    render(<Sorteio rifaId="r1" dono />)
    await userEvent.click(await screen.findByRole('button', { name: 'Resetar sorteio' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar reset' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Só o dono da rifa pode fazer isso.')
  })

  it('colaborador não vê o botão de sortear', async () => {
    m.premios = PREMIOS
    m.vendas = [{ numero: 5 }]
    render(<Sorteio rifaId="r1" dono={false} />)
    expect(await screen.findAllByText(/Aguardando sorteio/)).toHaveLength(2)
    expect(screen.queryByRole('button', { name: 'Sortear próximo prêmio' })).toBeNull()
  })

  it('falha de conexão ao sortear não deixa o botão travado', async () => {
    m.premios = PREMIOS
    m.vendas = [{ numero: 5 }]
    m.rpc.mockRejectedValueOnce(new Error('rede'))
    render(<Sorteio rifaId="r1" dono />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sortear próximo prêmio' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Realizar sorteio' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha de conexão')
    expect(screen.getByRole('button', { name: 'Sortear próximo prêmio' })).toBeEnabled()
  })

  it('mostra erro quando a carga falha', async () => {
    m.erroSelect = { message: 'boom' }
    render(<Sorteio rifaId="r1" dono />)
    expect(await screen.findByRole('alert')).toHaveTextContent('boom')
  })
})
