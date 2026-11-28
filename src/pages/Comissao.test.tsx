import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../lib/supabase', () => {
  const lista = Promise.resolve({ data: [], error: null })
  return {
    supabase: {
      auth: {
        getSession: () => Promise.resolve({ data: { session: { user: {} } } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        signOut: vi.fn(),
      },
      from: (t: string) => ({
        select: () =>
          t === 'numeros_vendidos'
            ? Promise.resolve({ data: [{ numero: 7 }], error: null })
            : { order: () => lista },
      }),
    },
  }
})

vi.mock('../lib/imagemRifa', () => ({ gerarImagemRifa: () => Promise.resolve(new Blob(['x'])) }))

import Comissao from './Comissao'

describe('Comissao', () => {
  it('aba Números mostra a grade sem compradores', async () => {
    render(<Comissao />)
    const aba = await screen.findByRole('tab', { name: 'Números' })
    expect(screen.getAllByRole('tab').map((t) => t.textContent).slice(0, 2)).toEqual(['Registrar', 'Números'])
    await userEvent.click(aba)
    expect(await screen.findByText('1 de 320 vendidos')).toBeInTheDocument()
    expect(screen.getByLabelText('Número 7, vendido')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Compartilhar' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeInTheDocument()
  })
  it('tem link discreto para a página pública', async () => {
    render(<Comissao />)
    expect(await screen.findByRole('link', { name: '← Ver página pública' })).toHaveAttribute('href', '#/')
  })
})
