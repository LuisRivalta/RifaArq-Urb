import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

const gerar = vi.fn(() => Promise.resolve(new Blob(['x'], { type: 'image/png' })))
vi.mock('../lib/imagemRifa', () => ({ gerarImagemRifa: () => gerar() }))

import { CompartilharRifa } from './CompartilharRifa'

const nav = navigator as unknown as Record<string, unknown>
afterEach(() => {
  delete nav.canShare
  delete nav.share
  vi.restoreAllMocks()
})

const pronto = () => screen.findByRole('button', { name: 'Compartilhar' }).then(async (b) => {
  await waitFor(() => expect(b).toBeEnabled())
  return b
})
function espiarDownload() {
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
  return vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
}

describe('CompartilharRifa', () => {
  it('desabilitado sem dados', () => {
    render(<CompartilharRifa nome="Rifa X" total={10} vendidos={null} />)
    expect(screen.getByRole('button', { name: 'Compartilhar' })).toBeDisabled()
  })

  it('usa navigator.share com o arquivo já pronto', async () => {
    const share = vi.fn(() => Promise.resolve())
    nav.canShare = () => true
    nav.share = share
    render(<CompartilharRifa nome="Rifa X" total={10} vendidos={new Set([1])} />)
    await userEvent.click(await pronto())
    expect(share).toHaveBeenCalled()
    const arg = (share.mock.calls[0] as unknown as [ShareData])[0]
    expect(arg.title).toBe('Lote da Sorte')
    expect(arg.files?.[0].name).toMatch(/^lote-da-sorte-\d{4}-\d{2}-\d{2}\.png$/)
  })

  it('baixa o PNG quando não dá para compartilhar', async () => {
    const clique = espiarDownload()
    render(<CompartilharRifa nome="Rifa X" total={10} vendidos={new Set()} />)
    await userEvent.click(await pronto())
    expect(clique).toHaveBeenCalled()
    expect((clique.mock.contexts[0] as HTMLAnchorElement).download).toMatch(/^lote-da-sorte-.*\.png$/)
  })

  it('NotAllowedError do share cai no download', async () => {
    const clique = espiarDownload()
    nav.canShare = () => true
    nav.share = () => Promise.reject(new DOMException('gesto', 'NotAllowedError'))
    render(<CompartilharRifa nome="Rifa X" total={10} vendidos={new Set()} />)
    await userEvent.click(await pronto())
    await waitFor(() => expect(clique).toHaveBeenCalled())
  })

  it('cancelar o compartilhamento não mostra erro nem baixa', async () => {
    const clique = espiarDownload()
    const share = vi.fn(() => Promise.reject(new DOMException('cancelado', 'AbortError')))
    nav.canShare = () => true
    nav.share = share
    render(<CompartilharRifa nome="Rifa X" total={10} vendidos={new Set()} />)
    await userEvent.click(await pronto())
    await waitFor(() => expect(share).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 0))
    expect(clique).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
  it('falha na geração oferece "Tentar de novo" e regenera', async () => {
    gerar.mockClear()
    gerar.mockImplementationOnce(() => Promise.reject(new Error('x')))
    render(<CompartilharRifa nome="Rifa X" total={10} vendidos={new Set()} />)
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    await pronto()
    expect(gerar).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})