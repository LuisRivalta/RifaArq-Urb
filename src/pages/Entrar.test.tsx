import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const rpc = vi.fn(() => Promise.resolve({ data: 0, error: null }))
const signIn = vi.fn(() => Promise.resolve({ data: { session: {} }, error: null }))
const signUp = vi.fn(() => Promise.resolve({ data: { session: {} }, error: null }))
vi.mock('../lib/supabase', () => ({
  supabase: { auth: { signInWithPassword: (...a: unknown[]) => signIn(...(a as [])), signUp: (...a: unknown[]) => signUp(...(a as [])) }, rpc: (...a: unknown[]) => rpc(...(a as [])) },
}))

import Entrar from './Entrar'

describe('Entrar', () => {
  it('entra, aceita convites e vai para o painel', async () => {
    window.location.hash = '#/entrar'
    render(<Entrar />)
    await userEvent.type(screen.getByLabelText('E-mail'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(signIn).toHaveBeenCalledWith({ email: 'a@b.com', password: '123456' })
    await vi.waitFor(() => expect(window.location.hash).toBe('#/painel'))
    expect(rpc).toHaveBeenCalledWith('aceitar_convites')
  })
  it('cria conta e volta para onde veio', async () => {
    window.location.hash = '#/entrar?voltar=' + encodeURIComponent('#/r/abc/admin')
    render(<Entrar />)
    await userEvent.click(screen.getByRole('tab', { name: 'Criar conta' }))
    await userEvent.type(screen.getByLabelText('E-mail'), 'a@b.com')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(signUp).toHaveBeenCalledWith({ email: 'a@b.com', password: '123456' })
    await vi.waitFor(() => expect(window.location.hash).toBe('#/r/abc/admin'))
    expect(rpc).toHaveBeenCalledWith('aceitar_convites')
  })
})
