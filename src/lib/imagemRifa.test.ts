import { describe, expect, it } from 'vitest'
import { layoutGrade } from './imagemRifa'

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
    expect(layoutGrade(321, 1080).linhas).toBe(21)
  })
})
