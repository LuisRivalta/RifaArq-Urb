import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Grade } from './Grade'
import { Ranking } from './Ranking'

describe('Grade', () => {
  it('mostra 270 células com estado e contador', () => {
    render(<Grade vendidos={new Set([2, 270])} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(270)
    expect(screen.getByLabelText('Número 2, vendido')).toHaveClass('vendido')
    expect(screen.getByLabelText('Número 3, livre')).not.toHaveClass('vendido')
    expect(screen.getByText('2 de 270 vendidos')).toBeInTheDocument()
  })
})

describe('Ranking', () => {
  it('empate divide a posição', () => {
    render(
      <Ranking
        linhas={[
          { vendedor: 'Ana', quantidade: 5 },
          { vendedor: 'Bia', quantidade: 5 },
          { vendedor: 'Caio', quantidade: 2 },
        ]}
      />,
    )
    const pos = (nome: string) =>
      within(screen.getByText(nome).closest('tr')!).getAllByRole('cell')[0].textContent
    expect(pos('Ana')).toBe('1º')
    expect(pos('Bia')).toBe('1º')
    expect(pos('Caio')).toBe('3º')
  })
})
