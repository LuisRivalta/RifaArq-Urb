import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn(() => Promise.resolve({ error: null })) }))
vi.mock('../lib/supabase', () => ({
  supabase: { from: () => ({ update: (d: unknown) => (m.update(d), { eq: m.eq }) }) },
}))

import { Vendedores } from './Vendedores'

describe('Vendedores', () => {
  it('edita o nome do vendedor', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('  Ana Paula ')
    const onMudou = vi.fn()
    render(<Vendedores rifaId="r1" vendedores={[{ id: 7, nome: 'Ana' }]} onMudou={onMudou} />)
    await userEvent.click(screen.getByRole('button', { name: 'Editar nome de Ana' }))
    expect(m.update).toHaveBeenCalledWith({ nome: 'Ana Paula' })
    expect(m.eq).toHaveBeenCalledWith('id', 7)
    await waitFor(() => expect(onMudou).toHaveBeenCalled())
  })
})
