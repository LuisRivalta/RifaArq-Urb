import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: { user: {} } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signOut: vi.fn(),
    },
    rpc: (...a: unknown[]) => rpc(...a),
  },
}))

import Painel from './Painel'

const rifa = { id: '1', codigo: 'natal-abc', nome: 'Rifa de Natal', total: 320, papel: 'dono', vendidos: 12, encerrada: false }

describe('Painel', () => {
  it('lista as rifas do usuário', async () => {
    rpc.mockResolvedValue({
      data: [{ id: '1', codigo: 'natal-abc', nome: 'Rifa de Natal', total: 320, papel: 'dono', vendidos: 12, encerrada: false }],
      error: null,
    })
    render(<Painel />)
    expect(await screen.findByText('Rifa de Natal')).toBeInTheDocument()
    expect(screen.getByText('12 de 320 vendidos')).toBeInTheDocument()
    expect(screen.getByText('Dono')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Rifa de Natal/ })).toHaveAttribute('href', '#/r/natal-abc/admin')
    expect(rpc).toHaveBeenCalledWith('aceitar_convites') // convite guardado depois do login também vale
    expect(rpc).toHaveBeenCalledWith('minhas_rifas')
  })
  it('compartilhar usa navigator.share com a URL pública, sem navegar', async () => {
    rpc.mockResolvedValue({ data: [rifa], error: null })
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    window.location.hash = '#/painel'
    render(<Painel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Compartilhar link da rifa Rifa de Natal' }))
    expect(share).toHaveBeenCalledWith({
      title: 'Rifa de Natal',
      text: 'Confira a rifa Rifa de Natal',
      url: expect.stringMatching(/#\/r\/natal-abc$/),
    })
    expect(window.location.hash).toBe('#/painel')
  })
  it('sem navigator.share copia o link e avisa', async () => {
    rpc.mockResolvedValue({ data: [rifa], error: null })
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<Painel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Compartilhar link da rifa Rifa de Natal' }))
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/#\/r\/natal-abc$/))
    expect(await screen.findByText('Link copiado')).toBeInTheDocument()
  })
  it('aviso some sozinho', async () => {
    rpc.mockResolvedValue({ data: [rifa], error: null })
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true })
    render(<Painel />)
    await userEvent.click(await screen.findByRole('button', { name: /Compartilhar/ }))
    expect(await screen.findByText('Link copiado')).toBeInTheDocument()
    await vi.waitFor(() => expect(screen.queryByText('Link copiado')).toBeNull(), { timeout: 4000 })
  })
  it('falha de share e cópia cai no prompt, AbortError não', async () => {
    rpc.mockResolvedValue({ data: [rifa], error: null })
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null)
    Object.defineProperty(navigator, 'share', { value: vi.fn().mockRejectedValue(new Error('x')), configurable: true })
    render(<Painel />)
    const btn = await screen.findByRole('button', { name: /Compartilhar/ })
    await userEvent.click(btn)
    expect(prompt).toHaveBeenCalledWith('Copie o link da rifa:', expect.stringMatching(/#\/r\/natal-abc$/))
    prompt.mockClear()
    Object.defineProperty(navigator, 'share', { value: vi.fn().mockRejectedValue(new DOMException('x', 'AbortError')), configurable: true })
    await userEvent.click(btn)
    expect(prompt).not.toHaveBeenCalled()
  })
  it('rifa de superadmin mostra o selo', async () => {
    rpc.mockResolvedValue({
      data: [{ id: '2', codigo: 'x-abc', nome: 'Rifa X', total: 10, papel: 'superadmin', vendidos: 0, encerrada: false }],
      error: null,
    })
    render(<Painel />)
    expect(await screen.findByText('Superadmin')).toHaveClass('selo')
  })
  it('nova rifa chama criar_rifa e navega para o admin', async () => {
    rpc.mockImplementation((f: string) =>
      Promise.resolve(f === 'criar_rifa' ? { data: 'festa-x1y', error: null } : { data: [], error: null }),
    )
    render(<Painel />)
    await userEvent.click(await screen.findByRole('button', { name: 'Nova rifa' }))
    await userEvent.type(screen.getByLabelText('Nome da rifa'), '  Festa  ')
    await userEvent.clear(screen.getByLabelText('Quantidade de números'))
    await userEvent.type(screen.getByLabelText('Quantidade de números'), '50')
    await userEvent.click(screen.getByRole('button', { name: 'Criar rifa' }))
    expect(rpc).toHaveBeenCalledWith('criar_rifa', { p_nome: 'Festa', p_total: 50 })
    await vi.waitFor(() => expect(window.location.hash).toBe('#/r/festa-x1y/admin'))
  })
  it('mostra erro do Supabase', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'x' } })
    render(<Painel />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar suas rifas.')
  })
})
