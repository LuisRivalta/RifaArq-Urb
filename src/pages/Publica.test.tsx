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
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver ranking' }))
    expect(await screen.findByText('Ana')).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })
})
