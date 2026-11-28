import { afterEach, describe, expect, it, vi } from 'vitest'
import { gerarImagemRifa, layoutGrade } from './imagemRifa'

describe('layoutGrade', () => {
  it('320 números em 16 colunas cabem centralizados em 1080px', () => {
    const g = layoutGrade(320, 1080)
    expect(g.colunas).toBe(16)
    expect(g.linhas).toBe(20)
    expect(g.tamanho).toBeGreaterThanOrEqual(48)
    const larg = g.colunas * g.tamanho + (g.colunas - 1) * g.gap
    expect(g.x0 * 2 + larg).toBeLessThanOrEqual(1081)
    expect(g.x0).toBeGreaterThanOrEqual(64)
    expect(g.alturaGrade).toBe(20 * g.tamanho + 19 * g.gap)
  })
  it('arredonda linhas para cima', () => {
    expect(layoutGrade(51, 1080).linhas).toBe(6)
  })
  it('50 e 100 números em 10 colunas', () => {
    expect(layoutGrade(50, 1080)).toMatchObject({ colunas: 10, linhas: 5 })
    expect(layoutGrade(100, 1080)).toMatchObject({ colunas: 10, linhas: 10 })
  })
  it('poucos números não estouram a célula e ficam centralizados', () => {
    const g = layoutGrade(3, 1080)
    expect(g.colunas).toBe(3)
    expect(g.tamanho).toBeLessThanOrEqual(120)
    expect(Math.abs(g.x0 * 2 + 3 * g.tamanho + 2 * g.gap - 1080)).toBeLessThanOrEqual(1)
  })
  it('10000 números mantêm células legíveis (≥ 28px)', () => {
    const g = layoutGrade(10000, 1080)
    expect(g.tamanho).toBeGreaterThanOrEqual(28)
    expect(g.x0).toBeGreaterThanOrEqual(64)
    expect(g.linhas * g.colunas).toBeGreaterThanOrEqual(10000)
  })
})

describe('gerarImagemRifa', () => {
  afterEach(() => vi.restoreAllMocks())
  it('escreve o nome e o total da rifa', async () => {
    const textos: string[] = []
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_t, k) =>
        k === 'fillText' ? (s: string) => textos.push(s)
        : k === 'measureText' ? (s: string) => ({ width: s.length * 10 })
        : k === 'createLinearGradient' ? () => ({ addColorStop: () => {} })
        : () => {},
      set: () => true,
    })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['x'])))
    await gerarImagemRifa('Rifa da Formatura', 50, new Set([1, 2]))
    expect(textos).toContain('Rifa da Formatura')
    expect(textos).toContain('2 de 50 vendidos · 48 livres')
    expect(textos).toContain('50')
    expect(textos).not.toContain('51')
  })
})
