import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Seletor } from './Seletor'

const opcoes = [
  { valor: '1', rotulo: 'Ana' },
  { valor: '2', rotulo: 'Beto' },
  { valor: '3', rotulo: 'Caio' },
]

function Teste() {
  const [v, setV] = useState('')
  return <Seletor rotulo="Vendedor" opcoes={opcoes} valor={v} onChange={setV} />
}

describe('Seletor', () => {
  it('seleciona pelo teclado', async () => {
    const user = userEvent.setup()
    render(<Teste />)
    const botao = screen.getByRole('combobox', { name: 'Vendedor' })
    botao.focus()
    await user.keyboard('{ArrowDown}')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Enter}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(botao).toHaveTextContent('Beto')
    await user.keyboard('{End}{Enter}')
    expect(botao).toHaveTextContent('Caio')
    await user.keyboard(' ')
    expect(screen.getByRole('option', { name: 'Caio' })).toHaveAttribute('aria-selected', 'true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(botao).toHaveTextContent('Caio')
  })

  it('fecha ao clicar fora e escolhe com clique', async () => {
    const user = userEvent.setup()
    render(<Teste />)
    await user.click(screen.getByRole('combobox'))
    await user.click(document.body)
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.click(screen.getByRole('combobox'))
    await user.click(screen.getByRole('option', { name: 'Ana' }))
    expect(screen.getByRole('combobox')).toHaveTextContent('Ana')
  })
})
