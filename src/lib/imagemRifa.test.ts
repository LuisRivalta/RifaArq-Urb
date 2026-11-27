import { describe, expect, it } from 'vitest'
import { layoutGrade } from './imagemRifa'

describe('layoutGrade', () => {
  it('270 números em 15 colunas cabem centralizados em 1080px', () => {
    const g = layoutGrade(270, 1080)
    expect(g.colunas).toBe(15)
    expect(g.linhas).toBe(18)
    expect(g.tamanho).toBeGreaterThanOrEqual(50)
    const larg = g.colunas * g.tamanho + (g.colunas - 1) * g.gap
    expect(g.x0 * 2 + larg).toBeLessThanOrEqual(1081)
    expect(g.x0).toBeGreaterThanOrEqual(64)
    expect(g.alturaGrade).toBe(18 * g.tamanho + 17 * g.gap)
  })
  it('arredonda linhas para cima', () => {
    expect(layoutGrade(271, 1080).linhas).toBe(19)
  })
})
