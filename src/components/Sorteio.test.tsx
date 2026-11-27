import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let sorteios: unknown[] = []
let vendas: unknown[] = []
const insert = vi.fn(() => Promise.resolve({ error: null }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (t: string) => ({
      select: () => (t === 'sorteios' ? Promise.resolve({ data: sorteios, error: null }) : { order: () => Promise.resolve({ data: vendas, error: null }) }),
      insert,
    }),
  },
}))
vi.mock('../lib/sorteio', () => ({ sortearIndice: () => 2 }))

import { Sorteio } from './Sorteio'

beforeEach(() => { sorteios = []; vendas = []; insert.mockClear() })

describe('Sorteio', () => {
  it('sem vendas: botão desabilitado e aviso', async () => {
    render(<Sorteio />)
    expect(await screen.findByText('Nenhum número vendido ainda')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sortear' })).toBeDisabled()
  })

  it('com sorteio existente: mostra resultado sem botão', async () => {
    sorteios = [{ id: 1, sorteado_em: '2026-11-27T12:00:00Z', vendas: { numero: 24, comprador: 'Beto', vendedores: { nome: 'Ana' } } }]
    render(<Sorteio />)
    expect(await screen.findByText(/Número sorteado:/)).toHaveTextContent('Número sorteado: 24')
    expect(screen.queryByRole('button', { name: 'Sortear' })).toBeNull()
  })

  it('sorteia e insere a venda escolhida', async () => {
    vendas = [{ id: 10, numero: 2 }, { id: 11, numero: 5 }, { id: 12, numero: 24 }]
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<Sorteio />)
    await userEvent.click(await screen.findByRole('button', { name: 'Sortear' }))
    expect(insert).toHaveBeenCalledWith({ venda_id: 12 })
  })
})
