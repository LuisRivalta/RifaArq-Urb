import { describe, expect, it } from 'vitest'
import { buscarTodas } from './buscarTodas'

describe('buscarTodas', () => {
  it('junta as páginas até vir uma incompleta', async () => {
    const linhas = Array.from({ length: 2500 }, (_, i) => i)
    const pedidos: [number, number][] = []
    const r = await buscarTodas((de, ate) => {
      pedidos.push([de, ate])
      return Promise.resolve({ data: linhas.slice(de, ate + 1), error: null })
    })
    expect(r.data).toEqual(linhas)
    expect(pedidos).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })
  it('devolve o erro de qualquer página', async () => {
    const r = await buscarTodas((de) => Promise.resolve(de ? { data: null, error: { message: 'boom' } } : { data: Array(1000).fill(1), error: null }))
    expect(r).toEqual({ data: null, error: { message: 'boom' } })
  })
})
