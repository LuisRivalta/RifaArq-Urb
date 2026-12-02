export type Rota =
  | { tipo: 'inicio' }
  | { tipo: 'publica'; codigo: string }
  | { tipo: 'admin'; codigo: string }
  | { tipo: 'painel' }
  | { tipo: 'entrar' }
  | { tipo: 'convite'; token: string }
  | { tipo: 'redirecionar'; para: string }

export function lerRota(hash: string): Rota {
  // Só o prefixo ignora maiúsculas; código e token seguem como vieram.
  const caminho = hash.split('?')[0].replace(/(.)\/$/, '$1')
  const fixo = caminho.toLowerCase()
  if (fixo === '' || fixo === '#' || fixo === '#/') return { tipo: 'inicio' }
  if (fixo === '#/comissao') return { tipo: 'redirecionar', para: '#/painel' } // link antigo
  if (fixo === '#/entrar') return { tipo: 'entrar' }
  const c = caminho.match(/^#\/convite\/([a-zA-Z0-9]+)$/i)
  if (c) return { tipo: 'convite', token: c[1] }
  const m = caminho.match(/^#\/r\/([a-zA-Z0-9-]+)(\/admin)?$/i)
  if (m) return m[2] ? { tipo: 'admin', codigo: m[1] } : { tipo: 'publica', codigo: m[1] }
  return { tipo: 'painel' }
}
