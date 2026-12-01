import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const rifaA = { nome: 'Rifa A', total: 10, vendidos: [], ranking: [], premios: [], premios_ranking: [] }
const rpc = vi.fn((_f: string, a: { p_codigo: string }) =>
  a.p_codigo === 'rifa-a' ? Promise.resolve({ data: rifaA, error: null }) : new Promise(() => {}),
)
vi.mock('./lib/supabase', () => ({ supabase: { rpc: (f: string, a: { p_codigo: string }) => rpc(f, a) } }))
vi.mock('./lib/imagemRifa', () => ({ gerarImagemRifa: () => Promise.resolve(new Blob(['x'])) }))

import App from './App'

describe('App', () => {
  it('ao trocar de rifa não mostra o nome da anterior', async () => {
    window.location.hash = '#/r/rifa-a'
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Rifa A' })).toBeInTheDocument()
    await act(async () => {
      window.location.hash = '#/r/rifa-b'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.queryByText('Rifa A')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Carregando…' })).toBeInTheDocument()
  })
  it('mostra o crédito do autor com e-mail', async () => {
    window.location.hash = '#/r/rifa-a'
    render(<App />)
    expect(await screen.findByRole('link', { name: 'luisg16fernandes@gmail.com' })).toHaveAttribute('href', 'mailto:luisg16fernandes@gmail.com')
    expect(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/5516994135663/)
    expect(screen.getByRole('link', { name: 'Instagram @luis_rivalta' })).toHaveAttribute('href', 'https://www.instagram.com/luis_rivalta')
    expect(screen.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/luisrivalta')
  })
})
