import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ rpc: vi.fn(), convites: [] as unknown[] }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: m.rpc,
    from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: m.convites, error: null }) }) }),
  },
}))

import { ColaboradoresRifa } from './ColaboradoresRifa'

const MEMBROS = [
  { user_id: 'u1', email: 'dona@x.com', papel: 'dono' },
  { user_id: 'u2', email: 'luis@x.com', papel: 'colaborador' },
]

beforeEach(() => {
  m.convites = [{ email: 'novo@x.com' }]
  m.rpc.mockReset()
  m.rpc.mockImplementation((fn: string) => Promise.resolve({ data: fn === 'membros_rifa' ? MEMBROS : null, error: null }))
  vi.restoreAllMocks()
})

describe('ColaboradoresRifa', () => {
  it('lista membros (dono sem remover) e convites', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    const membros = screen.getByRole('list', { name: 'Membros' })
    expect(await within(membros).findByText('dona@x.com · dono')).toBeInTheDocument()
    expect(within(membros).getAllByRole('button', { name: 'Remover' })).toHaveLength(1)
    expect(screen.getByText('novo@x.com')).toBeInTheDocument()
    expect(screen.getByText(/Dica: peça para a pessoa criar a conta antes/)).toBeInTheDocument()
  })

  it('convidar: e-mail inválido, adicionado e convite guardado', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    const campo = screen.getByLabelText('E-mail')
    await userEvent.type(campo, 'sem-arroba')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe um e-mail válido.')
    expect(m.rpc).not.toHaveBeenCalledWith('convidar_colaborador', expect.anything())

    m.rpc.mockImplementationOnce(() => Promise.resolve({ data: 'adicionado', error: null }))
    await userEvent.clear(campo)
    await userEvent.type(campo, 'ana@x.com')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(m.rpc).toHaveBeenCalledWith('convidar_colaborador', { p_rifa: 'r1', p_email: 'ana@x.com' })
    expect(await screen.findByText('Adicionado(a) à rifa.')).toBeInTheDocument()

    m.rpc.mockImplementationOnce(() => Promise.resolve({ data: 'convidado', error: null }))
    await userEvent.type(campo, 'bia@x.com')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByText('Convite guardado. Peça para a pessoa criar a conta com este e-mail.')).toBeInTheDocument()
  })

  it('convidar quem já é membro não chama o banco', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    await screen.findByText('dona@x.com · dono')
    await userEvent.type(screen.getByLabelText('E-mail'), 'Dona@x.com')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Essa pessoa já faz parte da rifa.')
    expect(m.rpc).not.toHaveBeenCalledWith('convidar_colaborador', expect.anything())
  })

  it('remover pede confirmação', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    render(<ColaboradoresRifa rifaId="r1" />)
    const botao = await within(screen.getByRole('list', { name: 'Membros' })).findByRole('button', { name: 'Remover' })
    await userEvent.click(botao)
    expect(m.rpc).not.toHaveBeenCalledWith('remover_colaborador', expect.anything())
    await userEvent.click(botao)
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(m.rpc).toHaveBeenCalledWith('remover_colaborador', { p_rifa: 'r1', p_user: 'u2' })
    expect(await screen.findByText('Colaborador removido.')).toBeInTheDocument()
  })

  it('cancelar convite', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(m.rpc).toHaveBeenCalledWith('cancelar_convite', { p_rifa: 'r1', p_email: 'novo@x.com' })
    expect(await screen.findByText('Convite cancelado.')).toBeInTheDocument()
  })
})
