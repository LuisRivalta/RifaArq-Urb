import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'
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

const gerar = vi.fn(() => Promise.resolve(new Blob(['x'])))
vi.mock('../lib/imagemRifa', () => ({ gerarImagemRifa: () => gerar() }))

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
  it('antes da primeira carga mostra – / 270 e Carregando…', () => {
    render(<Publica />)
    expect(screen.getByText('– / 270')).toBeInTheDocument()
    expect(screen.getByText('Carregando…')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
  it('polling sem mudança não regenera a imagem', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      gerar.mockClear()
      render(<Publica />)
      await screen.findByText('1 / 270')
      await act(() => vi.advanceTimersByTimeAsync(500))
      expect(gerar).toHaveBeenCalledTimes(1)
      await act(() => vi.advanceTimersByTimeAsync(31_000))
      expect(gerar).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})