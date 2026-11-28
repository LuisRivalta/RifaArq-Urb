import { describe, it, expect } from 'vitest'
import { paraLogin, mostrar } from './telefone'

describe('telefone', () => {
  it('converte celular com e sem máscara/DDI', () => {
    expect(paraLogin('(11) 99876-5432')).toBe('5511998765432@tel.lotedasorte.app')
    expect(paraLogin('+55 11 99876-5432')).toBe('5511998765432@tel.lotedasorte.app')
  })
  it('mantém e-mail das contas antigas e recusa lixo', () => {
    expect(paraLogin(' Ana@X.com ')).toBe('ana@x.com')
    expect(paraLogin('1234')).toBeNull()
    expect(paraLogin('a@b')).toBeNull()
  })
  it('mostra o número formatado', () => {
    expect(mostrar('5511998765432@tel.lotedasorte.app')).toBe('(11) 99876-5432')
    expect(mostrar('ana@x.com')).toBe('ana@x.com')
  })
})
