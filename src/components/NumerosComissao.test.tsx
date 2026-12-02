import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

let resposta: Promise<unknown> = new Promise(() => {})
vi.mock('../lib/supabase', () => ({ supabase: { from: () => ({ select: () => ({ eq: () => ({ order: () => ({ range: () => resposta }) }) }) }) } }))
vi.mock('../lib/imagemRifa', () => ({ gerarImagemRifa: () => new Promise(() => {}) }))

import { NumerosComissao } from './NumerosComissao'

describe('NumerosComissao', () => {
  it('antes de carregar mostra "Carregando…" e não deixa compartilhar', () => {
    render(<NumerosComissao rifaId="r1" nome="Rifa X" total={10} />)
    expect(screen.getByText('Carregando…')).toBeInTheDocument()
    expect(screen.queryByText(/livres/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compartilhar' })).toBeDisabled()
  })
  it('erro sem dados mostra alerta sem grade', async () => {
    resposta = Promise.resolve({ data: null, error: { message: 'x' } })
    render(<NumerosComissao rifaId="r1" nome="Rifa X" total={10} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Compartilhar' })).toBeDisabled()
  })
})
