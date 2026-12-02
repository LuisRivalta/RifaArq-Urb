import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const rpc = vi.fn(() => Promise.resolve({ data: 0, error: null }))
const signIn = vi.fn(() => Promise.resolve({ data: { session: { user: { user_metadata: { display_name: 'Luis Rivalta' } } } }, error: null }))
const signUp = vi.fn(() => Promise.resolve({ data: { session: {} }, error: null }))
vi.mock('../lib/supabase', () => ({
  supabase: { auth: { signInWithPassword: (...a: unknown[]) => signIn(...(a as [])), signUp: (...a: unknown[]) => signUp(...(a as [])) }, rpc: (...a: unknown[]) => rpc(...(a as [])) },
}))

import Entrar, { saudacao } from './Entrar'

describe('Entrar', () => {
  it('saudação neutra com o primeiro nome', () => {
    expect(saudacao('Maria Luiza Souza')).toBe('Olá, Maria! Que bom ter você aqui.')
    expect(saudacao(undefined)).toBe('Olá! Que bom ter você aqui.')
  })
  it('entra, aceita convites e vai para o painel', async () => {
    window.location.hash = '#/entrar'
    render(<Entrar />)
    await userEvent.type(screen.getByLabelText('Celular'), '11998765432')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(signIn).toHaveBeenCalledWith({ email: '5511998765432@tel.lotedasorte.app', password: '123456' })
    expect(await screen.findByRole('status')).toHaveTextContent('Olá, Luis! Que bom ter você aqui.')
    await vi.waitFor(() => expect(window.location.hash).toBe('#/painel'), { timeout: 3000 })
    expect(rpc).toHaveBeenCalledWith('aceitar_convites')
  })
  it('cria conta e volta para onde veio', async () => {
    window.location.hash = '#/entrar?voltar=' + encodeURIComponent('#/r/abc/admin')
    render(<Entrar />)
    await userEvent.click(screen.getByRole('tab', { name: 'Criar conta' }))
    await userEvent.type(screen.getByLabelText('Nome completo'), '  Ana   Souza ')
    await userEvent.type(screen.getByLabelText('Celular'), '11998765432')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(signUp).toHaveBeenCalledWith({ email: '5511998765432@tel.lotedasorte.app', password: '123456', options: { data: { display_name: 'Ana Souza' } } })
    await vi.waitFor(() => expect(window.location.hash).toBe('#/r/abc/admin'), { timeout: 3000 })
    expect(rpc).toHaveBeenCalledWith('aceitar_convites')
  })
  it('login com @ fala em e-mail, não em celular', async () => {
    window.location.hash = '#/entrar'
    render(<Entrar />)
    await userEvent.type(screen.getByLabelText('Celular'), 'ana@x')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe um e-mail válido.')
    signIn.mockResolvedValueOnce({ data: { session: null }, error: { message: 'Invalid' } } as never)
    await userEvent.type(screen.getByLabelText('Celular'), '.com')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.')
  })
  it('conta criada sem sessão avisa para entrar', async () => {
    signUp.mockResolvedValueOnce({ data: { session: null }, error: null } as never)
    window.location.hash = '#/entrar'
    render(<Entrar />)
    await userEvent.click(screen.getByRole('tab', { name: 'Criar conta' }))
    await userEvent.type(screen.getByLabelText('Nome completo'), 'Ana Souza')
    await userEvent.type(screen.getByLabelText('Nome completo'), '  Ana   Souza ')
    await userEvent.type(screen.getByLabelText('Celular'), '11998765432')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Conta criada. Agora é só entrar.')
    expect(window.location.hash).toBe('#/entrar')
  })
  it('criar conta exige nome completo', async () => {
    window.location.hash = '#/entrar'
    render(<Entrar />)
    await userEvent.click(screen.getByRole('tab', { name: 'Criar conta' }))
    await userEvent.type(screen.getByLabelText('Nome completo'), 'Ana')
    await userEvent.type(screen.getByLabelText('Celular'), '11998765432')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    signUp.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe seu nome completo.')
    expect(signUp).not.toHaveBeenCalled()
  })
  it('falha de rede libera o botão e mostra erro', async () => {
    signIn.mockRejectedValueOnce(new Error('rede'))
    window.location.hash = '#/entrar'
    render(<Entrar />)
    await userEvent.type(screen.getByLabelText('Celular'), '11998765432')
    await userEvent.type(screen.getByLabelText('Senha'), '123456')
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })
})
