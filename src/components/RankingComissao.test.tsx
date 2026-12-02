import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const vendedores = [
  { id: 1, nome: 'Zeca' }, { id: 2, nome: 'Ana' }, { id: 3, nome: 'Bia' }, { id: 4, nome: 'Caio' },
]
const vendas = [
  { id: 1, numero: 1, pagamento: 'pix', vendedor_id: 1 },
  { id: 2, numero: 2, pagamento: 'dinheiro', vendedor_id: 1 },
  { id: 3, numero: 3, pagamento: 'pix', vendedor_id: 2 },
  { id: 4, numero: 4, pagamento: 'pix', vendedor_id: 2 },
  { id: 5, numero: 5, pagamento: 'pix', vendedor_id: 3 },
]
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (t: string) => ({
      select: () => ({
        eq: () => {
          const r = Promise.resolve({ data: t === 'vendas' ? vendas : t === 'premios_ranking' ? [{ posicao: 1, descricao: 'R$ 50' }, { posicao: 3, descricao: 'Brinde' }, { posicao: 4, descricao: 'Chaveiro' }] : vendedores, error: null })
          return Object.assign(r, { order: () => ({ range: () => r }) })
        },
      }),
    }),
  },
}))

import { RankingComissao } from './RankingComissao'

describe('RankingComissao', () => {
  it('agrega, empata, lista zerado por último e marca os líderes', async () => {
    render(<RankingComissao rifaId="r1" />)
    await screen.findByText('Ana')
    const linhas = screen.getAllByRole('row').slice(1)
    const txt = linhas.map((r) => within(r).getAllByRole('cell').map((c) => c.textContent))
    expect(txt).toEqual([
      ['1º', 'AnaPrêmio R$ 50', '2', '2', '0'],
      ['1º', 'ZecaPrêmio R$ 50', '2', '1', '1'],
      ['3º', 'BiaPrêmio Brinde', '1', '1', '0'],
      ['—', 'Caio', '0', '0', '0'], // sem venda: sem posição nem prêmio
    ])
    expect(screen.getAllByText('Prêmio R$ 50')).toHaveLength(2)
    expect(screen.getByText('Números vendidos:').textContent).toBe('Números vendidos: 5')
  })
})
