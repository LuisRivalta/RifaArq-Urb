import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }))

import { NovaRifa } from './NovaRifa'

describe('NovaRifa', () => {
  it('falha de rede libera o botão e mostra erro', async () => {
    rpc.mockRejectedValueOnce(new Error('rede'))
    render(<NovaRifa onCancelar={() => {}} />)
    await userEvent.type(screen.getByLabelText('Nome da rifa'), 'Teste')
    await userEvent.click(screen.getByRole('button', { name: 'Criar rifa' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível criar a rifa')
    expect(screen.getByRole('button', { name: 'Criar rifa' })).toBeEnabled()
  })
})
