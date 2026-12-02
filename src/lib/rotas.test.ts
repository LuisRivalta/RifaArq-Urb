import { describe, expect, it } from 'vitest'
import { lerRota } from './rotas'

describe('lerRota', () => {
  it('raiz redireciona para a Rifa de Natal', () => {
    expect(lerRota('')).toEqual({ tipo: 'redirecionar', para: '#/r/natal-arq-urb' })
    expect(lerRota('#/')).toEqual({ tipo: 'redirecionar', para: '#/r/natal-arq-urb' })
  })
  it('comissao redireciona para o admin da Rifa de Natal', () => {
    expect(lerRota('#/comissao')).toEqual({ tipo: 'redirecionar', para: '#/r/natal-arq-urb/admin' })
  })
  it('publica, admin, painel e entrar', () => {
    expect(lerRota('#/r/abc-x1z')).toEqual({ tipo: 'publica', codigo: 'abc-x1z' })
    expect(lerRota('#/r/abc-x1z/admin')).toEqual({ tipo: 'admin', codigo: 'abc-x1z' })
    expect(lerRota('#/painel')).toEqual({ tipo: 'painel' })
    expect(lerRota('#/entrar')).toEqual({ tipo: 'entrar' })
    expect(lerRota('#/convite/ab12cd')).toEqual({ tipo: 'convite', token: 'ab12cd' })
    expect(lerRota('#/entrar?voltar=%23%2Fr%2Fa%2Fadmin')).toEqual({ tipo: 'entrar' })
  })
  it('desconhecido vai para o painel', () => {
    expect(lerRota('#/xyz')).toEqual({ tipo: 'painel' })
    expect(lerRota('#/r/')).toEqual({ tipo: 'painel' })
  })
  it('ignora barra final e maiúsculas só no prefixo; código e token ficam como vieram', () => {
    expect(lerRota('#/R/ABC-x1z/')).toEqual({ tipo: 'publica', codigo: 'ABC-x1z' })
    expect(lerRota('#/Convite/AbC12')).toEqual({ tipo: 'convite', token: 'AbC12' })
    expect(lerRota('#/r/abc/Admin/')).toEqual({ tipo: 'admin', codigo: 'abc' })
    expect(lerRota('#/Entrar/?voltar=X')).toEqual({ tipo: 'entrar' })
    expect(lerRota('#/COMISSAO')).toEqual({ tipo: 'redirecionar', para: '#/r/natal-arq-urb/admin' })
  })
})
