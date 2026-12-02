import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  sessao: { user: {} } as unknown,
  rifas: [] as unknown[],
  erroRifas: false,
}))
vi.mock('../lib/supabase', () => {
  const lista = Promise.resolve({ data: [], error: null })
  return {
    supabase: {
      auth: {
        getSession: () => Promise.resolve({ data: { session: m.sessao } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        signOut: vi.fn(),
      },
      rpc: (fn: string) =>
        Promise.resolve(fn === 'minhas_rifas' && m.erroRifas ? { data: null, error: { message: 'x' } } : { data: m.rifas, error: null }),
      from: (t: string) => ({
        select: () => ({
          eq: () =>
            t === 'vendas'
              ? { order: () => ({ range: () => Promise.resolve({ data: [{ numero: 7 }], error: null }) }) }
              : { order: () => lista, maybeSingle: () => Promise.resolve({ data: null, error: null }) },
        }),
      }),
    },
  }
})

vi.mock('../lib/imagemRifa', () => ({ gerarImagemRifa: () => Promise.resolve(new Blob(['x'])) }))

import Comissao from './Comissao'

const rifa = (papel: string) => ({ id: 'r1', codigo: 'natal-abc', nome: 'Rifa de Natal', total: 50, papel, vendidos: 1, encerrada: false })

beforeEach(() => {
  m.sessao = { user: {} }
  m.rifas = [rifa('colaborador')]
  m.erroRifas = false
  window.location.hash = ''
})

describe('Comissao', () => {
  it('aba Números mostra a grade da rifa', async () => {
    render(<Comissao codigo="natal-abc" />)
    const aba = await screen.findByRole('tab', { name: 'Números' })
    expect(screen.getByRole('heading', { name: 'Rifa de Natal' })).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Registrar', 'Números', 'Vendas', 'Ranking', 'Vendedores', 'Sorteio'])
    await userEvent.click(aba)
    expect(await screen.findByText('1 de 50 vendidos')).toBeInTheDocument()
    expect(screen.getByLabelText('Número 7, vendido')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Compartilhar' })).toBeEnabled()
  })

  it('links do cabeçalho', async () => {
    render(<Comissao codigo="natal-abc" />)
    expect(await screen.findByRole('link', { name: 'Ver página pública' })).toHaveAttribute('href', '#/r/natal-abc')
    expect(screen.getByRole('link', { name: 'Minhas rifas' })).toHaveAttribute('href', '#/painel')
  })

  it('dono vê abas Configurações e Colaboradores', async () => {
    m.rifas = [rifa('dono')]
    render(<Comissao codigo="natal-abc" />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Configurações' }))
    expect(screen.getByRole('heading', { name: 'Dados da rifa' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Colaboradores' }))
    expect(screen.getByRole('heading', { name: 'Adicionar colaborador' })).toBeInTheDocument()
  })

  it('superadmin vê abas de dono e o selo', async () => {
    m.rifas = [rifa('superadmin')]
    render(<Comissao codigo="natal-abc" />)
    expect(await screen.findByText('Superadmin')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Configurações' }))
    expect(screen.getByRole('heading', { name: 'Dados da rifa' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Colaboradores' })).toBeInTheDocument()
  })

  it('erro ao recarregar mantém a rifa e mostra aviso', async () => {
    m.rifas = [rifa('dono')]
    render(<Comissao codigo="natal-abc" />)
    await userEvent.click(await screen.findByRole('tab', { name: 'Configurações' }))
    m.erroRifas = true
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }))
    expect(await screen.findByText('Não foi possível carregar a rifa.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Rifa de Natal' })).toBeInTheDocument()
  })

  it('quem não é membro vê aviso e link para o painel', async () => {
    m.rifas = []
    render(<Comissao codigo="natal-abc" />)
    expect(await screen.findByText('Você não tem acesso a esta rifa.')).toBeInTheDocument()
    expect(screen.getByText(/link de convite/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Minhas rifas' })).toHaveAttribute('href', '#/painel')
  })

  it('sem sessão vai para entrar com retorno', async () => {
    m.sessao = null
    render(<Comissao codigo="natal-abc" />)
    await waitFor(() => expect(window.location.hash).toBe('#/entrar?voltar=#/r/natal-abc/admin'))
  })

  describe('abas rolaveis', () => {
    const scrollBy = vi.fn()
    const scrollIntoView = vi.fn()
    function medidas(scroll: number, cliente: number) {
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => scroll })
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => cliente })
    }
    beforeEach(() => {
      scrollBy.mockClear()
      scrollIntoView.mockClear()
      HTMLElement.prototype.scrollBy = scrollBy
      HTMLElement.prototype.scrollIntoView = scrollIntoView
    })
    afterEach(() => {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollWidth')
      Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
    })

    it('sem estouro não mostra setas', async () => {
      medidas(300, 300)
      const { container } = render(<Comissao codigo="natal-abc" />)
      await screen.findByRole('tab', { name: 'Números' })
      expect(container.querySelector('.seta')).toBeNull()
    })

    it('com estouro mostra a seta da direita e ela rola ~70%', async () => {
      medidas(800, 300)
      const { container } = render(<Comissao codigo="natal-abc" />)
      await screen.findByRole('tab', { name: 'Números' })
      expect(container.querySelector('.seta.esq')).toBeNull()
      await waitFor(() => expect(container.querySelector('.seta.dir')).not.toBeNull())
      await userEvent.click(container.querySelector('.seta.dir') as HTMLElement)
      expect(scrollBy).toHaveBeenCalledWith({ left: 210 })
    })

    it('aba ativa é centralizada ao mudar', async () => {
      render(<Comissao codigo="natal-abc" />)
      await userEvent.click(await screen.findByRole('tab', { name: 'Números' }))
      expect(scrollIntoView).toHaveBeenLastCalledWith({ inline: 'center', block: 'nearest' })
    })
  })
})
