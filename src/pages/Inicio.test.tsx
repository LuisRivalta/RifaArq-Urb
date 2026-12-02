import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const sessao = vi.hoisted(() => ({ atual: null as unknown }))
vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: sessao.atual } }) } },
}))

import Inicio from './Inicio'
import { NOME_DO_APP } from '../lib/marca'

describe('Inicio', () => {
  it('apresenta o app e leva a criar a rifa ou entrar', async () => {
    render(<Inicio />)
    expect(screen.getByRole('heading', { level: 1, name: NOME_DO_APP })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Criar minha rifa' })).toHaveAttribute('href', '#/entrar')
    expect(screen.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '#/entrar')
  })
  it('logado: criar vai direto ao painel', async () => {
    sessao.atual = { user: {} }
    render(<Inicio />)
    await vi.waitFor(() => expect(screen.getByRole('link', { name: 'Criar minha rifa' })).toHaveAttribute('href', '#/painel'))
  })
})
