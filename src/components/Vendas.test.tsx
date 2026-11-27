import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const venda = {
  id: 1, numero: 5, comprador: 'Beto', pagamento: 'dinheiro', comprovante_path: null,
  vendedores: { nome: 'Ana' },
}
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({ order: () => Promise.resolve({ data: [venda], error: null }) }),
      delete: () => ({ eq: () => Promise.resolve({ error: { code: '23503', message: 'fk' } }) }),
    }),
  },
}))

import { Vendas } from './Vendas'

describe('Vendas', () => {
  it('avisa quando o número já foi sorteado', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<Vendas />)
    await userEvent.click(await screen.findByText('Desfazer'))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Esse número foi sorteado e não pode ser desfeito',
    )
  })
})
