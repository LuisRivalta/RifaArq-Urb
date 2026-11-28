import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Grade } from './Grade'
import { Ranking } from './Ranking'

describe('Grade', () => {
  it('mostra 320 células com estado e contador', () => {
    render(<Grade vendidos={new Set([2, 320])} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(320)
    expect(screen.getByLabelText('Número 2, vendido')).toHaveClass('vendido')
    expect(screen.getByLabelText('Número 3, livre')).not.toHaveClass('vendido')
    expect(screen.getByText('2 de 320 vendidos')).toBeInTheDocument()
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
    expect(screen.getByText('1º lugar, Ana e Bia, 5 números, prêmio de R$ 50')).toBeInTheDocument()
    expect(screen.getByText('3º lugar, Caio, 2 números')).toBeInTheDocument()
  })
})
