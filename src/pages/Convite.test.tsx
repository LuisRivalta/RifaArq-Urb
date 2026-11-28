import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ rpc: vi.fn(), sessao: null as unknown }))
vi.mock('../lib/supabase', () => ({
  supabase: { rpc: m.rpc, auth: { getSession: () => Promise.resolve({ data: { session: m.sessao } }) } },
}))

import Convite from './Convite'

const INFO = { rifa_nome: 'Rifa de Natal', codigo: 'natal' }

beforeEach(() => {
  m.sessao = null
  m.rpc.mockReset()
  m.rpc.mockImplementation((fn: string) => Promise.resolve({ data: fn === 'info_convite' ? INFO : null, error: null }))
})

describe('Convite', () => {
  it('link inválido', async () => {
    m.rpc.mockResolvedValue({ data: null, error: null })
    render(<Convite token="x" />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Link de convite inválido ou desativado.')
  })

  it('sem login mostra a rifa e manda para entrar com volta', async () => {
    render(<Convite token="abc" />)
    expect(await screen.findByText('Rifa de Natal')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Entre ou crie sua conta/ })).toHaveAttribute('href', '#/entrar?voltar=%23%2Fconvite%2Fabc')
    expect(m.rpc).toHaveBeenCalledWith('info_convite', { p_token: 'abc' })
  })

  it('logado pede entrada', async () => {
    m.sessao = { user: { id: 'u1' } }
    render(<Convite token="abc" />)
    m.rpc.mockResolvedValueOnce({ data: 'pedido', error: null })
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir para entrar' }))
    expect(m.rpc).toHaveBeenCalledWith('pedir_entrada', { p_token: 'abc' })
    expect(await screen.findByText('Pedido enviado! Aguarde a aprovação do organizador.')).toBeInTheDocument()
  })

  it('já membro ganha link para a administração', async () => {
    m.sessao = { user: { id: 'u1' } }
    render(<Convite token="abc" />)
    m.rpc.mockResolvedValueOnce({ data: 'ja_membro', error: null })
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir para entrar' }))
    expect(await screen.findByText('Você já faz parte desta rifa.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir para a administração' })).toHaveAttribute('href', '#/r/natal/admin')
  })

  it('erro do banco aparece', async () => {
    m.sessao = { user: { id: 'u1' } }
    render(<Convite token="abc" />)
    m.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Link de convite inválido ou desativado.' } })
    await userEvent.click(await screen.findByRole('button', { name: 'Pedir para entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Link de convite inválido')
  })
})
