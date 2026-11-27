import { describe, expect, it } from 'vitest'
import { sortearIndice } from './sorteio'

describe('sortearIndice', () => {
  it('fica em [0, tamanho)', () => {
    for (let i = 0; i < 1000; i++) {
      const x = sortearIndice(3)
      expect(x >= 0 && x < 3).toBe(true)
    }
    expect(sortearIndice(1)).toBe(0)
  })
  it('lança se tamanho < 1', () => {
    expect(() => sortearIndice(0)).toThrow()
  })
})
