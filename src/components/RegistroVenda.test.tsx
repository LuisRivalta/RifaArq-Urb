import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  rpc: vi.fn(),
  vendidos: [] as number[],
}))
vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: m.rpc,
    from: () => ({
      select: () => ({ eq: () => ({ order: () => ({ range: () => Promise.resolve({ data: m.vendidos.map((numero) => ({ numero })), error: null }) }) }) }),
    }),
    storage: { from: () => ({ upload: m.upload, remove: m.remove }) },
  },
}))

import { RegistroVenda } from './RegistroVenda'

const RIFA = '11111111-2222-3333-4444-555555555555'
const vendedores = [{ id: 7, nome: 'Ana' }]
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])
const foto = () => new File([PNG], 'comp.jpeg', { type: 'image/png' })

async function escolher(user: ReturnType<typeof userEvent.setup>, numeros: number[]) {
  await user.click(screen.getByRole('button', { name: /escolher números|alterar números/i }))
  for (const n of numeros) await user.click(await screen.findByLabelText(String(n)))
  await user.click(screen.getByRole('button', { name: 'Confirmar' }))
}

async function preencher(user: ReturnType<typeof userEvent.setup>, numeros = [5, 2]) {
  await user.click(screen.getByRole('combobox', { name: 'Vendedor' }))
  await user.click(screen.getByRole('option', { name: 'Ana' }))
  await user.type(screen.getByLabelText('Comprador'), 'Beto')
  await escolher(user, numeros)
}

beforeEach(() => {
  vi.clearAllMocks()
  m.upload.mockResolvedValue({ error: null })
  m.remove.mockResolvedValue({ error: null })
  m.rpc.mockResolvedValue({ error: null })
  m.vendidos = []
})

describe('RegistroVenda', () => {
  it('controle segmentado: Dinheiro trava a zona e Pix libera de novo', async () => {
    const user = userEvent.setup()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'Pagamento' })).toBeInTheDocument()
    const pix = screen.getByRole('radio', { name: 'Pix' })
    const dinheiro = screen.getByRole('radio', { name: 'Dinheiro' })
    expect(pix).toBeChecked()
    expect(screen.getByLabelText(/comprovante/i)).toBeEnabled()
    await user.click(dinheiro)
    expect(dinheiro).toBeChecked()
    expect(screen.getByLabelText(/comprovante/i)).toBeDisabled()
    expect(document.querySelector('.bloqueado .zona')).not.toBeNull()
    await user.click(pix)
    expect(screen.getByLabelText(/comprovante/i)).toBeEnabled()
    expect(document.querySelector('.bloqueado')).toBeNull()
  })

  it('dinheiro bloqueia o anexo', async () => {
    const user = userEvent.setup()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={() => {}} />)
    await user.click(screen.getByRole('radio', { name: 'Dinheiro' }))
    expect(screen.getByLabelText(/comprovante/i)).toBeDisabled()
    expect(document.querySelector('.bloqueado')).not.toBeNull()
  })

  it('arquivo escolhido antes é descartado ao marcar dinheiro', async () => {
    const user = userEvent.setup()
    const onRegistrado = vi.fn()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={onRegistrado} />)
    await user.upload(screen.getByLabelText(/comprovante/i), foto())
    await user.click(screen.getByRole('radio', { name: 'Dinheiro' }))
    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    await waitFor(() => expect(onRegistrado).toHaveBeenCalled())
    expect(m.upload).not.toHaveBeenCalled()
    expect(m.rpc).toHaveBeenCalledWith('registrar_venda', {
      p_rifa: RIFA,
      p_numeros: [2, 5],
      p_vendedor_id: 7,
      p_comprador: 'Beto',
      p_pagamento: 'dinheiro',
      p_comprovante_path: null,
    })
    expect(await screen.findByText('Registrado: números 2, 5')).toBeInTheDocument()
  })

  it('Pix sem arquivo mostra aviso e não chama rpc', async () => {
    const user = userEvent.setup()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={() => {}} />)
    await preencher(user)
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    expect(await screen.findByText('Anexe o comprovante')).toBeInTheDocument()
    expect(m.rpc).not.toHaveBeenCalled()
  })

  it('sem números não envia', async () => {
    const user = userEvent.setup()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={() => {}} />)
    await user.click(screen.getByRole('radio', { name: 'Dinheiro' }))
    await preencher(user, [])
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    expect(await screen.findByText('Escolha ao menos um número.')).toBeInTheDocument()
    expect(m.rpc).not.toHaveBeenCalled()
  })

  it('modal trava os vendidos, confirma em chips e envia os escolhidos ordenados', async () => {
    m.vendidos = [3]
    const user = userEvent.setup()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={() => {}} />)
    await user.click(screen.getByRole('button', { name: /^Escolher números/ }))
    expect(await screen.findByLabelText('3 vendido')).toBeDisabled()
    await user.click(screen.getByLabelText('9'))
    await user.click(screen.getByLabelText('4'))
    await user.click(screen.getByLabelText('1'))
    expect(screen.getByText('3 selecionado(s)')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull()
    const chips = screen.getByRole('list', { name: 'Números escolhidos' })
    expect(chips).toHaveTextContent('1×4×9×')
    await user.click(screen.getByRole('button', { name: 'Remover 4' }))
    expect(screen.getByRole('button', { name: 'Remover 9' })).toHaveFocus()
    await user.click(screen.getByRole('combobox', { name: 'Vendedor' }))
    await user.click(screen.getByRole('option', { name: 'Ana' }))
    await user.type(screen.getByLabelText('Comprador'), 'Beto')
    await user.click(screen.getByRole('radio', { name: 'Dinheiro' }))
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    await waitFor(() => expect(m.rpc).toHaveBeenCalled())
    expect(m.rpc.mock.calls[0][1].p_numeros).toEqual([1, 9])
  })

  it('arquivo grande ou de tipo errado não envia', async () => {
    const user = userEvent.setup({ applyAccept: false })
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={() => {}} />)
    await preencher(user)
    const grande = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'g.png', { type: 'image/png' })
    await user.upload(screen.getByLabelText(/comprovante/i), grande)
    expect(await screen.findByRole('alert')).toHaveTextContent('5 MB')
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('5 MB')
    const svg = new File(['<svg><script>alert(1)</script></svg>'], 'a.jpg', { type: 'image/jpeg' })
    await user.upload(screen.getByLabelText(/comprovante/i), svg)
    expect(await screen.findByText(/^Arquivo inválido/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    expect(await screen.findByText(/^Arquivo inválido/)).toBeInTheDocument()
    expect(m.upload).not.toHaveBeenCalled()
  })

  it('rpc com erro remove o arquivo enviado e mostra a mensagem', async () => {
    m.rpc.mockResolvedValue({ error: { message: 'Número(s) já vendido(s): 5' } })
    const user = userEvent.setup()
    const onRegistrado = vi.fn()
    const onFalhou = vi.fn()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={onRegistrado} onFalhou={onFalhou} />)
    await preencher(user)
    await user.upload(screen.getByLabelText(/comprovante/i), foto())
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    expect(await screen.findByText('Número(s) já vendido(s): 5')).toBeInTheDocument()
    const path = m.upload.mock.calls[0][0]
    expect(path).toMatch(new RegExp(`^${RIFA}/[0-9a-f-]{36}\\.png$`)) // prefixo da rifa; extensão pelos bytes, não pelo nome .jpeg
    expect(m.upload.mock.calls[0][2]).toEqual({ contentType: 'image/png', upsert: false })
    expect(m.remove).toHaveBeenCalledWith([path])
    expect(onRegistrado).not.toHaveBeenCalled()
    expect(onFalhou).toHaveBeenCalled() // a tela recarrega a rifa (pode ter sido encerrada)
  })

  it('Pix válido envia com o prefixo da rifa e passa o mesmo caminho ao rpc', async () => {
    const user = userEvent.setup()
    render(<RegistroVenda rifaId={RIFA} total={320} vendedores={vendedores} onRegistrado={() => {}} />)
    await preencher(user)
    await user.upload(screen.getByLabelText(/comprovante/i), foto())
    await user.click(screen.getByRole('button', { name: 'Registrar venda' }))
    await waitFor(() => expect(m.rpc).toHaveBeenCalled())
    const path = m.upload.mock.calls[0][0]
    expect(path.startsWith(`${RIFA}/`)).toBe(true)
    expect(m.rpc.mock.calls[0][1]).toMatchObject({ p_rifa: RIFA, p_pagamento: 'pix', p_comprovante_path: path })
  })

  it('rifa encerrada: aviso e registrar desabilitado', () => {
    render(<RegistroVenda rifaId={RIFA} total={320} encerrada vendedores={vendedores} onRegistrado={() => {}} />)
    expect(screen.getByText(/Rifa encerrada/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Registrar venda' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Escolher números/ })).toBeDisabled()
  })
})