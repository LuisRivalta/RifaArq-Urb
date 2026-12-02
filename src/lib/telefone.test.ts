import { describe, it, expect } from 'vitest'
import { paraLogin, mostrar } from './telefone'

describe('telefone', () => {
  it('converte celular com e sem máscara/DDI', () => {
    expect(paraLogin('(11) 99876-5432')).toBe('5511998765432@tel.lotedasorte.app')
    expect(paraLogin('+55 11 99876-5432')).toBe('5511998765432@tel.lotedasorte.app')
  })
  it('tira zeros à esquerda e exige DDI 55 com 12 ou 13 dígitos', () => {
    expect(paraLogin('011 99876-5432')).toBe('5511998765432@tel.lotedasorte.app')
    expect(paraLogin('0055 11 99876-5432')).toBe('5511998765432@tel.lotedasorte.app')
    expect(paraLogin('(011) 3333-4444')).toBe('551133334444@tel.lotedasorte.app')
    expect(paraLogin('+1 212 555 0100 1')).toBeNull()
    expect(paraLogin('44 11 99876-5432')).toBeNull()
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
