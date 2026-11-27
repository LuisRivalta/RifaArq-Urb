import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../lib/imagemRifa', () => ({
  gerarImagemRifa: vi.fn(() => Promise.resolve(new Blob(['x'], { type: 'image/png' }))),
}))

import { CompartilharRifa } from './CompartilharRifa'

const nav = navigator as unknown as Record<string, unknown>
afterEach(() => {
  delete nav.canShare
  delete nav.share
  vi.restoreAllMocks()
})

describe('CompartilharRifa', () => {
  it('usa navigator.share quando canShare aceita arquivos', async () => {
    const share = vi.fn(() => Promise.resolve())
    nav.canShare = () => true
    nav.share = share
    render(<CompartilharRifa vendidos={new Set([1])} />)
    await userEvent.click(screen.getByRole('button', { name: /Compartilhar/ }))
    await waitFor(() => expect(share).toHaveBeenCalled())
    const arg = (share.mock.calls[0] as unknown as [ShareData])[0]
    expect(arg.title).toBe('Lote da Sorte')
    expect(arg.files?.[0].name).toMatch(/^lote-da-sorte-\d{4}-\d{2}-\d{2}\.png$/)
  })

  it('baixa o PNG quando não dá para compartilhar', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<CompartilharRifa vendidos={new Set()} />)
    await userEvent.click(screen.getByRole('button', { name: /Compartilhar/ }))
    await waitFor(() => expect(clique).toHaveBeenCalled())
    expect((clique.mock.contexts[0] as HTMLAnchorElement).download).toMatch(/^lote-da-sorte-.*\.png$/)
  })

  it('cancelar o compartilhamento não mostra erro', async () => {
    const share = vi.fn(() => Promise.reject(new DOMException('cancelado', 'AbortError')))
    nav.canShare = () => true
    nav.share = share
    render(<CompartilharRifa vendidos={new Set()} />)
    await userEvent.click(screen.getByRole('button', { name: /Compartilhar/ }))
    await waitFor(() => expect(share).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByRole('button', { name: /Compartilhar/ })).toBeEnabled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
