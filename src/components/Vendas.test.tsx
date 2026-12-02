import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ rpc: vi.fn(), remove: vi.fn(), eq: vi.fn(), vazio: false, erroVendedores: false }))
const venda = {
  id: 1, numero: 5, comprador: 'Beto', pagamento: 'pix', comprovante_path: 'r1/a.png',
  vendedor_id: 10, vendedores: { nome: 'Ana' },
}
const VENDEDORES = [{ id: 10, nome: 'Ana' }, { id: 11, nome: 'Caio' }]
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: m.rpc,
    storage: { from: () => ({ remove: m.remove }) },
    from: (t: string) => ({
      select: () => ({
        eq: (c: string, v: unknown) => (
          m.eq(c, v), { order: () => { const r = Promise.resolve(
            t === 'vendedores'
              ? { data: m.erroVendedores ? null : VENDEDORES, error: m.erroVendedores ? { message: 'x' } : null }
              : { data: m.vazio ? [] : [venda], error: null },
          ); return Object.assign(r, { range: () => r }) } }
        ),
      }),
    }),
  },
}))

import { Vendas } from './Vendas'

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

describe('Vendas', () => {
  it('sem vendas mostra estado vazio; erro dos vendedores aparece', async () => {
    m.vazio = true
    m.erroVendedores = true
    render(<Vendas rifaId="r1" />)
    expect(await screen.findByText('Nenhuma venda registrada ainda')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar os vendedores')
    m.vazio = false
    m.erroVendedores = false
  })

  it('troca o vendedor da venda', async () => {
    m.rpc.mockResolvedValue({ data: null, error: null })
    render(<Vendas rifaId="r1" />)
    const campo = await screen.findByLabelText('Vendedor do número 5')
    await waitFor(() => expect(campo).toHaveValue('10'))
    await userEvent.selectOptions(campo, '11')
    expect(window.confirm).toHaveBeenCalledWith('Passar o número 5 de Ana para Caio?')
    expect(m.rpc).toHaveBeenCalledWith('trocar_vendedor_venda', { p_venda: 1, p_vendedor_id: 11 })
  })

  it('filtra pela rifa, desfaz via rpc e apaga o arquivo devolvido', async () => {
    m.rpc.mockResolvedValue({ data: 'r1/a.png', error: null })
    render(<Vendas rifaId="r1" />)
    await userEvent.click(await screen.findByText('Desfazer'))
    expect(m.eq).toHaveBeenCalledWith('rifa_id', 'r1')
    expect(m.rpc).toHaveBeenCalledWith('desfazer_venda', { p_venda: 1 })
    await waitFor(() => expect(m.remove).toHaveBeenCalledWith(['r1/a.png']))
  })

  it('caminho nulo não apaga; erro do banco aparece', async () => {
    m.rpc.mockResolvedValueOnce({ data: null, error: null })
    render(<Vendas rifaId="r1" />)
    await userEvent.click(await screen.findByText('Desfazer'))
    expect(m.remove).not.toHaveBeenCalled()
    m.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Rifa encerrada: o sorteio já começou' } })
    await userEvent.click(screen.getByText('Desfazer'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Rifa encerrada')
  })

  it('rifa encerrada desabilita desfazer com aviso', async () => {
    render(<Vendas rifaId="r1" encerrada />)
    expect(await screen.findByText('Desfazer')).toBeDisabled()
    expect(screen.getByText(/as vendas não podem ser desfeitas/)).toBeInTheDocument()
  })
})
