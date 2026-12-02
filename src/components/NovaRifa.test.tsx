import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }))

import { NovaRifa } from './NovaRifa'

describe('NovaRifa', () => {
  it('recusa quantidade acima de 5000 sem chamar o banco', async () => {
    render(<NovaRifa onCancelar={() => {}} />)
    await userEvent.type(screen.getByLabelText('Nome da rifa'), 'Teste')
    const qtd = screen.getByLabelText('Quantidade de números')
    await userEvent.clear(qtd)
    await userEvent.type(qtd, '5001')
    fireEvent.submit(qtd.closest('form')!) // o navegador já barraria pelo max; aqui testa a checagem do código
    expect(await screen.findByRole('alert')).toHaveTextContent('de 1 a 5000')
    expect(rpc).not.toHaveBeenCalled()
  })

  it('falha de rede libera o botão e mostra erro', async () => {
    rpc.mockRejectedValueOnce(new Error('rede'))
    render(<NovaRifa onCancelar={() => {}} />)
    await userEvent.type(screen.getByLabelText('Nome da rifa'), 'Teste')
    await userEvent.click(screen.getByRole('button', { name: 'Criar rifa' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível criar a rifa')
    expect(screen.getByRole('button', { name: 'Criar rifa' })).toBeEnabled()
  })
})
