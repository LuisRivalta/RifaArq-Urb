import { afterEach, describe, expect, it, vi } from 'vitest'
import { animarSorteio } from './animacaoSorteio'

afterEach(() => vi.unstubAllGlobals())

describe('animarSorteio', () => {
  it('tela de vitória é um diálogo modal; abortar tira a tela e devolve o foco', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true })) // menos movimento: vai direto à vitória
    Element.prototype.animate = vi.fn(() => ({ finished: Promise.resolve() })) as unknown as Element['animate']
    const botao = document.createElement('button')
    document.body.append(botao)
    botao.focus()
    const ctl = new AbortController()
    const fim = animarSorteio({ candidatos: [1, 2], vencedor: 2, celula: () => null, titulo: '1º prêmio', sinal: ctl.signal })
    await vi.waitFor(() => expect(document.querySelector('.vitoria')).not.toBeNull())
    const cena = document.querySelector('.vitoria')!
    expect(cena.getAttribute('role')).toBe('dialog')
    expect(cena.getAttribute('aria-modal')).toBe('true')
    expect(document.activeElement).toBe(cena)
    ctl.abort()
    await fim
    expect(document.querySelector('.vitoria')).toBeNull()
    expect(document.activeElement).toBe(botao)
  })
})
