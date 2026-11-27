import { describe, expect, it } from 'vitest'
import { parseNumeros } from './numeros'

describe('parseNumeros', () => {
  it('aceita e ordena', () => {
    expect(parseNumeros('2, 5 24')).toEqual({ ok: true, numeros: [2, 5, 24] })
    expect(parseNumeros('5,5;2')).toEqual({ ok: true, numeros: [2, 5] })
  })
  it('rejeita invalidos', () => {
    for (const t of ['0', '271', 'abc', '   ', '2.5']) expect(parseNumeros(t).ok).toBe(false)
    expect((parseNumeros('3, 300') as { erro: string }).erro).toContain('300')
  })
})
