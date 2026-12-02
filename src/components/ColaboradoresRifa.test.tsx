import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ rpc: vi.fn(), convites: [] as unknown[], token: null as string | null, pedidos: [] as unknown[] }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: m.rpc,
    from: () => ({ select: () => ({ eq: () => Promise.resolve({ data: m.convites, error: null }) }) }),
  },
}))

import { ColaboradoresRifa } from './ColaboradoresRifa'

const MEMBROS = [
  { user_id: 'u1', email: 'dona@x.com', papel: 'dono' },
  { user_id: 'u2', email: 'luis@x.com', papel: 'colaborador', pode_aprovar: false },
]

beforeEach(() => {
  m.convites = [{ email: 'novo@x.com' }]
  m.token = null
  m.pedidos = []
  m.rpc.mockReset()
  m.rpc.mockImplementation((fn: string) =>
    Promise.resolve({
      data: fn === 'membros_rifa' ? MEMBROS : fn === 'pedidos_rifa' ? m.pedidos : fn === 'link_convite' ? m.token : null,
      error: null,
    }),
  )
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

  it('ação em andamento trava os botões e falha de rede vira aviso', async () => {
    m.pedidos = [{ user_id: 'u9', email: 'p@x.com' }]
    render(<ColaboradoresRifa rifaId="r1" />)
    const aprovar = await screen.findByRole('button', { name: 'Aprovar' })
    let falhar = (_e: Error) => {}
    m.rpc.mockImplementationOnce(() => new Promise((_ok, erro) => (falhar = erro)))
    await userEvent.click(aprovar)
    expect(aprovar).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Recusar' })).toBeDisabled()
    falhar(new Error('rede'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha de conexão. Tente de novo.')
    expect(screen.getByRole('button', { name: 'Aprovar' })).toBeEnabled()
  })

  it('mostra o nome junto do celular', async () => {
    MEMBROS.push({ user_id: 'u3', email: '5516981313293@tel.lotedasorte.app', papel: 'colaborador', nome: 'Malu Silva' } as never)
    render(<ColaboradoresRifa rifaId="r1" />)
    expect(await screen.findByText('Malu Silva · (16) 98131-3293 · colaborador')).toBeInTheDocument()
    MEMBROS.pop()
  })

  it('convidar: celular inválido, adicionado e convite guardado', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    const campo = screen.getByLabelText('Celular')
    await userEvent.type(campo, 'sem-arroba')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe um celular com DDD.')
    expect(m.rpc).not.toHaveBeenCalledWith('convidar_colaborador', expect.anything())

    m.rpc.mockImplementationOnce(() => Promise.resolve({ data: 'adicionado', error: null }))
    await userEvent.clear(campo)
    await userEvent.type(campo, '(11) 98888-7777')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(m.rpc).toHaveBeenCalledWith('convidar_colaborador', { p_rifa: 'r1', p_email: '5511988887777@tel.lotedasorte.app' })
    expect(await screen.findByText('Adicionado(a) à rifa.')).toBeInTheDocument()

    m.rpc.mockImplementationOnce(() => Promise.resolve({ data: 'convidado', error: null }))
    await userEvent.type(campo, 'bia@x.com')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByText('Convite guardado. Peça para a pessoa criar a conta com este celular.')).toBeInTheDocument()
  })

  it('convidar quem já é membro não chama o banco', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    await screen.findByText('dona@x.com · dono')
    await userEvent.type(screen.getByLabelText('Celular'), 'Dona@x.com')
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

  it('convidar por link: gerando 0,5 s, modal, copiar, trocar e desativar', async () => {
    const escrever = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escrever }, configurable: true })
    render(<ColaboradoresRifa rifaId="r1" />)
    await screen.findByText('dona@x.com · dono')
    m.rpc.mockImplementation((fn: string) =>
      Promise.resolve({ data: fn === 'gerar_link_convite' ? 'tok123' : null, error: null }),
    )
    const t0 = Date.now()
    await userEvent.click(screen.getByRole('button', { name: 'Convidar por link' }))
    expect(screen.getByRole('button', { name: /Gerando/ })).toBeDisabled()
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 2, name: 'Link de convite' })).toBeInTheDocument()
    expect(Date.now() - t0).toBeGreaterThanOrEqual(480)
    expect(m.rpc).toHaveBeenCalledWith('link_convite', { p_rifa: 'r1' })
    expect(m.rpc).toHaveBeenCalledWith('gerar_link_convite', { p_rifa: 'r1' })
    expect((screen.getByLabelText('Link') as HTMLInputElement).value).toMatch(/#\/convite\/tok123$/)

    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    expect(escrever).toHaveBeenCalledWith(expect.stringMatching(/#\/convite\/tok123$/))
    expect(await screen.findByRole('button', { name: 'Copiado!' })).toBeInTheDocument()

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    m.rpc.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Trocar link' }))
    expect(m.rpc).toHaveBeenCalledWith('gerar_link_convite', { p_rifa: 'r1' })
    expect(await screen.findByText('Link anterior desativado.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Desativar link' }))
    expect(m.rpc).toHaveBeenCalledWith('desativar_link_convite', { p_rifa: 'r1' })
    expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument()
  })

  it('falha de rede ao gerar volta o botão e mostra erro', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    await screen.findByText('dona@x.com · dono')
    m.rpc.mockImplementation(() => Promise.reject(new Error('rede')))
    await userEvent.click(screen.getByRole('button', { name: 'Convidar por link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Falha de conexão')
    expect(screen.getByRole('button', { name: 'Convidar por link' })).toBeEnabled()
  })

  it('link existente não chama gerar_link_convite', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    await screen.findByText('dona@x.com · dono')
    m.rpc.mockImplementation((fn: string) => Promise.resolve({ data: fn === 'link_convite' ? 'velho9' : null, error: null }))
    await userEvent.click(screen.getByRole('button', { name: 'Convidar por link' }))
    expect(((await screen.findByLabelText('Link')) as HTMLInputElement).value).toMatch(/#\/convite\/velho9$/)
    expect(m.rpc).not.toHaveBeenCalledWith('gerar_link_convite', expect.anything())
  })

  it('pedidos pendentes: aprovar e recusar', async () => {
    m.pedidos = [{ user_id: 'u9', email: 'quer@x.com' }]
    render(<ColaboradoresRifa rifaId="r1" />)
    const lista = screen.getByRole('list', { name: 'Pedidos pendentes' })
    await userEvent.click(await within(lista).findByRole('button', { name: 'Aprovar' }))
    expect(m.rpc).toHaveBeenCalledWith('aprovar_pedido', { p_rifa: 'r1', p_user: 'u9' })
    expect(await screen.findByText('quer@x.com agora é colaborador(a).')).toBeInTheDocument()
    await userEvent.click(within(lista).getByRole('button', { name: 'Recusar' }))
    expect(m.rpc).toHaveBeenCalledWith('recusar_pedido', { p_rifa: 'r1', p_user: 'u9' })
  })

  it('chave "Pode aprovar" chama definir_pode_aprovar', async () => {
    render(<ColaboradoresRifa rifaId="r1" />)
    const chave = await screen.findByRole('switch', { name: 'Pode aprovar novos membros: luis@x.com' })
    expect(screen.getAllByRole('switch')).toHaveLength(1)
    expect(chave).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(chave)
    expect(m.rpc).toHaveBeenCalledWith('definir_pode_aprovar', { p_rifa: 'r1', p_user: 'u2', p_valor: true })
  })

  it('aprovador (não dono) vê só os pedidos', async () => {
    m.pedidos = [{ user_id: 'u9', email: 'quer@x.com' }]
    render(<ColaboradoresRifa rifaId="r1" dono={false} />)
    expect(await screen.findByText('quer@x.com')).toBeInTheDocument()
    expect(screen.queryByText('Link de convite')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'Membros' })).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    expect(m.rpc).not.toHaveBeenCalledWith('membros_rifa', expect.anything())
    await userEvent.click(screen.getByRole('button', { name: 'Aprovar' }))
    expect(await screen.findByText('quer@x.com agora é colaborador(a).')).toBeInTheDocument()
  })

  it('falha em pedidos ou no link não derruba membros e convites', async () => {
    m.rpc.mockImplementation((fn: string) =>
      Promise.resolve(
        fn === 'membros_rifa'
          ? { data: MEMBROS, error: null }
          : fn === 'pedidos_rifa'
            ? { data: null, error: { code: 'PGRST202', message: 'função inexistente' } }
            : fn === 'link_convite'
              ? { data: null, error: { code: '42703', message: 'coluna inexistente' } }
              : { data: null, error: null },
      ),
    )
    render(<ColaboradoresRifa rifaId="r1" />)
    expect(await screen.findByText('dona@x.com · dono')).toBeInTheDocument()
    expect(screen.getByText('novo@x.com')).toBeInTheDocument()
    expect(screen.getByText('Não foi possível carregar os pedidos.')).toBeInTheDocument()
    expect(screen.getByText('Link de convite indisponível no momento.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Convidar por link' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remover' })).toBeInTheDocument()
  })
})
