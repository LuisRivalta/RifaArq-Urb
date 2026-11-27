import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const tabelas: Record<string, unknown[]> = {
  numeros_vendidos: [{ numero: 3 }],
  ranking: [{ vendedor: 'Ana', quantidade: 1 }],
  resultado: [],
}
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (t: string) => {
      const r = Promise.resolve({ data: tabelas[t], error: null })
      return { select: () => Object.assign(r, { limit: () => r }) }
    },
  },
}))

import Publica from './Publica'

describe('Publica', () => {
  it('ranking só aparece no modal depois de "Ver ranking"', async () => {
    render(<Publica />)
    await screen.findByText('1 / 270')
    expect(screen.queryByText(/1º lugar/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver ranking' }))
    expect(await screen.findByText(/1º lugar, Ana/)).toBeInTheDocument()
  })
  it('tem acesso discreto à área da comissão', async () => {
    render(<Publica />)
    expect(screen.getByRole('link', { name: 'Área da comissão' })).toHaveAttribute('href', '#/comissao')
  })
})
