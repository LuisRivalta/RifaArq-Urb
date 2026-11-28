import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Ranking } from './Ranking'

describe('Ranking', () => {
  it('pódio com 1º/2º/3º e empates agrupados', () => {
    render(
      <Ranking
        premios={[{ posicao: 1, descricao: 'R$ 50' }, { posicao: 4, descricao: 'Chaveiro' }]}
        linhas={[
          { vendedor: 'Bia', quantidade: 10 },
          { vendedor: 'Felipe', quantidade: 14 },
          { vendedor: 'Caio', quantidade: 10 },
          { vendedor: 'Duda', quantidade: 5 },
        ]}
      />,
    )
    expect(screen.getByText('1º lugar, Felipe, 14 números, prêmio: R$ 50')).toBeInTheDocument()
    expect(screen.getByText('2º lugar, Bia e Caio, 10 números')).toBeInTheDocument()
    expect(screen.queryByTestId('podio-3')).not.toBeInTheDocument()
    expect(screen.getByText('Prêmio: R$ 50')).toBeInTheDocument()
    // Duda fica em 4º, na lista
    const lista = screen.getAllByRole('list')[1]
    expect(within(lista).getByText('Duda')).toBeInTheDocument()
    expect(within(lista).getByText('4º')).toBeInTheDocument()
    expect(within(lista).getByText('Chaveiro')).toBeInTheDocument()
  })

  it('lista a partir do 4º com barra proporcional ao líder', () => {
    render(
      <Ranking
        linhas={[
          { vendedor: 'A', quantidade: 20 },
          { vendedor: 'B', quantidade: 15 },
          { vendedor: 'C', quantidade: 12 },
          { vendedor: 'D', quantidade: 10 },
          { vendedor: 'E', quantidade: 5 },
        ]}
      />,
    )
    const barras = screen.getAllByTestId('barra')
    expect(barras).toHaveLength(2)
    expect(barras[0]).toHaveStyle({ width: '50%' })
    expect(barras[1]).toHaveStyle({ width: '25%' })
  })

  it('menos de 3 vendedores mostra só os degraus existentes', () => {
    render(<Ranking linhas={[{ vendedor: 'Ana', quantidade: 1 }]} />)
    expect(screen.getByTestId('podio-1')).toBeInTheDocument()
    expect(screen.queryByTestId('podio-2')).not.toBeInTheDocument()
  })

  it('sem premiação não mostra prêmio', () => {
    render(<Ranking linhas={[{ vendedor: 'Ana', quantidade: 1 }]} />)
    expect(screen.getByText('1º lugar, Ana, 1 número')).toBeInTheDocument()
    expect(screen.queryByText(/Prêmio/)).not.toBeInTheDocument()
  })

  it('estado vazio', () => {
    render(<Ranking linhas={[]} />)
    expect(screen.getByText('Ainda não há vendas. O primeiro a vender assume a liderança!')).toBeInTheDocument()
  })
  it('esconde vendedores sem vendas; todos com 0 mostram o estado vazio', () => {
    const { rerender } = render(
      <Ranking linhas={[{ vendedor: 'Ana', quantidade: 3 }, { vendedor: 'Zé', quantidade: 0 }]} />,
    )
    expect(screen.queryByText(/Zé/)).not.toBeInTheDocument()
    expect(screen.queryByTestId('podio-2')).not.toBeInTheDocument()
    rerender(<Ranking linhas={[{ vendedor: 'Zé', quantidade: 0 }]} />)
    expect(screen.getByText('Ainda não há vendas. O primeiro a vender assume a liderança!')).toBeInTheDocument()
    expect(screen.queryByText(/Prêmio/)).not.toBeInTheDocument()
  })

  it('muitos empatados: 2 avatares e +N, nomes acessíveis', () => {
    const nomes = ['Ana', 'Bia', 'Caio', 'Duda', 'Edu']
    render(<Ranking premios={[{ posicao: 1, descricao: 'R$ 50' }]} linhas={nomes.map((vendedor) => ({ vendedor, quantidade: 4 }))} />)
    const degrau = screen.getByTestId('podio-1')
    expect(degrau.querySelectorAll('.avatar:not(.avatar-mais)')).toHaveLength(2)
    expect(within(degrau).getByText('+3')).toBeInTheDocument()
    expect(screen.getByText('1º lugar, Ana e Bia e Caio e Duda e Edu, 4 números, prêmio: R$ 50')).toBeInTheDocument()
  })
})
