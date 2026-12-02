import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  dados: {} as Record<string, unknown[]>,
  chamadas: [] as { t: string; op: string; args: unknown[]; eq: unknown[] }[],
  erroEm: null as null | ((c: { t: string; op: string; args: unknown[] }) => string | null),
  rpc: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: m.rpc,
    storage: { from: () => ({ remove: m.remove }) },
    from: (t: string) => {
      const c = { t, op: 'select', args: [] as unknown[], eq: [] as unknown[] }
      const q = {
        select: () => q,
        insert: (...a: unknown[]) => ((c.op = 'insert'), (c.args = a), m.chamadas.push(c), q),
        update: (...a: unknown[]) => ((c.op = 'update'), (c.args = a), m.chamadas.push(c), q),
        delete: () => ((c.op = 'delete'), m.chamadas.push(c), q),
        eq: (k: string, v: unknown) => (c.eq.push(k, v), q),
        order: () => q,
        maybeSingle: () => q,
        then: (ok: (r: unknown) => void) => {
          const msg = m.erroEm?.(c) ?? null
          ok({ data: c.op === 'select' ? m.dados[t] ?? [] : null, error: msg ? { message: msg } : null })
        },
      }
      return q
    },
  },
}))

import { ConfiguracoesRifa } from './ConfiguracoesRifa'

const props = { rifaId: 'r1', codigo: 'natal-abc', nome: 'Rifa de Natal', total: 50, onMudou: vi.fn() }
const escritas = () => m.chamadas.map((c) => [c.t, c.op, c.args[0], ...c.eq])

beforeEach(() => {
  m.dados = {}
  m.chamadas = []
  m.erroEm = null
  m.rpc.mockReset()
  m.remove.mockReset()
  props.onMudou.mockReset()
  vi.restoreAllMocks()
})

describe('ConfiguracoesRifa', () => {
  it('salva nome e quantidade e mostra erro do banco', async () => {
    m.rpc
      .mockResolvedValueOnce({ error: { message: 'Já existem números vendidos acima de 10' } })
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: null })
    render(<ConfiguracoesRifa {...props} />)
    const qtd = screen.getByLabelText('Quantidade de números')
    await userEvent.clear(qtd)
    await userEvent.type(qtd, '10')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }))
    expect(m.rpc).toHaveBeenCalledWith('atualizar_rifa', { p_rifa: 'r1', p_nome: 'Rifa de Natal', p_total: 10 })
    expect(await screen.findByRole('alert')).toHaveTextContent('Já existem números vendidos acima de 10')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }))
    expect(await screen.findByText('Dados salvos.')).toBeInTheDocument()
    expect(props.onMudou).toHaveBeenCalledTimes(1)
    expect(m.rpc).toHaveBeenCalledWith('salvar_info_rifa', { p_rifa: 'r1', p_preco_centavos: null, p_data_sorteio: null, p_como_comprar: '' })
  })

  it('falha ao ler os dados da rifa bloqueia o salvar', async () => {
    m.erroEm = (c) => (c.t === 'rifas' ? 'permission denied' : null)
    render(<ConfiguracoesRifa {...props} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar: permission denied')
    expect(screen.getByRole('button', { name: 'Salvar dados' })).toBeDisabled()
  })

  it('segunda parte do salvar falhando avisa o que ficou salvo', async () => {
    m.rpc.mockResolvedValueOnce({ error: null }).mockRejectedValueOnce(new Error('rede'))
    render(<ConfiguracoesRifa {...props} />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar dados' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nome e quantidade salvos, mas preço, data e como comprar não')
    expect(props.onMudou).toHaveBeenCalledTimes(1)
  })

  it('quantidade vazia é recusada no navegador', async () => {
    render(<ConfiguracoesRifa {...props} />)
    await userEvent.clear(screen.getByLabelText('Quantidade de números'))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('de 1 a 5000')
    expect(m.rpc).not.toHaveBeenCalled()
  })

  it('preço em reais vira centavos', async () => {
    m.rpc.mockResolvedValue({ error: null })
    render(<ConfiguracoesRifa {...props} />)
    await userEvent.type(screen.getByLabelText('Preço por número (R$, opcional)'), '12,50')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar dados' }))
    await waitFor(() =>
      expect(m.rpc).toHaveBeenCalledWith('salvar_info_rifa', expect.objectContaining({ p_preco_centavos: 1250 })),
    )
  })

  it('prêmios: adicionar, editar, remover e mover; sorteado travado', async () => {
    m.rpc.mockResolvedValue({ error: null })
    m.dados = {
      premios: [
        { id: 1, ordem: 1, descricao: 'Bicicleta' },
        { id: 2, ordem: 2, descricao: 'Cesta' },
        { id: 3, ordem: 3, descricao: 'Vale' },
      ],
      sorteios: [{ premio_id: 1 }],
    }
    render(<ConfiguracoesRifa {...props} />)
    expect(await screen.findByDisplayValue('Bicicleta')).toBeInTheDocument()
    expect(screen.getByText('Sorteado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remover 1º prêmio' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Descer 1º prêmio' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Subir 2º prêmio' })).toBeDisabled()

    await userEvent.type(screen.getByDisplayValue('Bicicleta'), ' aro 29')
    await userEvent.click(screen.getByRole('button', { name: 'Descer 2º prêmio' })) // Vale, Cesta
    await userEvent.click(screen.getByRole('button', { name: 'Remover 3º prêmio' })) // remove Cesta
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar prêmio' }))
    await userEvent.type(screen.getByLabelText('3º prêmio'), 'Panetone')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar prêmios' }))

    expect(m.rpc).toHaveBeenCalledWith('salvar_premios', {
      p_rifa: 'r1',
      p_premios: [{ id: 1, descricao: 'Bicicleta aro 29' }, { id: 3, descricao: 'Vale' }, { descricao: 'Panetone' }],
    })
    expect(await screen.findByText('Prêmios salvos.')).toBeInTheDocument()
    expect(escritas()).toEqual([])
  })

  it('falha ao carregar desabilita os botões de salvar', async () => {
    m.erroEm = (c) => (c.t === 'premios_ranking' ? 'fora do ar' : null)
    render(<ConfiguracoesRifa {...props} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('fora do ar')
    expect(screen.getByRole('button', { name: 'Salvar prêmios' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Salvar premiação' })).toBeDisabled()
  })
  it('prêmios: erro do banco interrompe e aparece', async () => {
    m.dados = { premios: [{ id: 1, ordem: 1, descricao: 'Bicicleta' }] }
    m.rpc.mockResolvedValue({ error: { message: 'Prêmio já sorteado não pode ser removido.' } })
    render(<ConfiguracoesRifa {...props} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Remover 1º prêmio' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar prêmios' })).toBeEnabled())
    await userEvent.click(screen.getByRole('button', { name: 'Salvar prêmios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('não pode ser removido')
  })

  it('premiação do ranking: substitui as linhas ou deixa sem premiação', async () => {
    m.dados = { premios_ranking: [{ posicao: 1, descricao: 'R$ 50' }] }
    m.rpc.mockResolvedValue({ error: null })
    render(<ConfiguracoesRifa {...props} />)
    expect(await screen.findByDisplayValue('R$ 50')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar posição' }))
    await userEvent.type(screen.getByLabelText('2º lugar'), 'R$ 20')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar premiação' }))
    expect(await screen.findByText('Premiação do ranking salva.')).toBeInTheDocument()
    expect(m.rpc).toHaveBeenLastCalledWith('salvar_premiacao', { p_rifa: 'r1', p_itens: ['R$ 50', 'R$ 20'] })
    expect(screen.getByRole('radiogroup', { name: 'Premiação do ranking' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Com premiação' })).toBeChecked()
    await userEvent.click(screen.getByRole('radio', { name: 'Sem premiação' }))
    expect(screen.getByRole('radio', { name: 'Sem premiação' })).toBeChecked()
    expect(screen.queryByLabelText('1º lugar')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Salvar premiação' }))
    await waitFor(() => expect(m.rpc).toHaveBeenLastCalledWith('salvar_premiacao', { p_rifa: 'r1', p_itens: [] }))
    expect(escritas()).toEqual([])
  })
  it('excluir exige o nome exato, apaga comprovantes e vai ao painel', async () => {
    m.rpc.mockResolvedValue({ data: ['r1/a.png', 'r1/b.pdf'], error: null })
    m.remove.mockResolvedValue({ data: [{}], error: null })
    const alerta = vi.spyOn(window, 'alert').mockImplementation(() => {})
    render(<ConfiguracoesRifa {...props} />)
    const botao = screen.getByRole('button', { name: 'Excluir rifa' })
    const campo = screen.getByLabelText('Digite o nome da rifa para confirmar')
    await userEvent.type(campo, 'Rifa de natal')
    expect(botao).toBeDisabled()
    await userEvent.clear(campo)
    await userEvent.type(campo, 'Rifa de Natal ')
    await userEvent.click(botao)
    expect(m.rpc).toHaveBeenCalledWith('excluir_rifa', { p_rifa: 'r1', p_confirmacao: 'Rifa de Natal ' })
    await waitFor(() => expect(window.location.hash).toBe('#/painel'))
    expect(m.remove).toHaveBeenCalledWith(['r1/a.png', 'r1/b.pdf'])
    expect(alerta.mock.calls[0][0]).toMatch(/1 comprovante/)
  })

  it('link público com copiar', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<ConfiguracoesRifa {...props} />)
    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }))
    expect(writeText.mock.calls[0][0]).toMatch(/#\/r\/natal-abc$/)
    expect(await screen.findByRole('button', { name: 'Copiado!' })).toBeInTheDocument()
  })
})
