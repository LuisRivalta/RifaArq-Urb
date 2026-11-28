export type Rota =
  | { tipo: 'publica'; codigo: string }
  | { tipo: 'admin'; codigo: string }
  | { tipo: 'painel' }
  | { tipo: 'entrar' }
  | { tipo: 'convite'; token: string }
  | { tipo: 'redirecionar'; para: string }

const NATAL = '#/r/natal-arq-urb'

export function lerRota(hash: string): Rota {
  const caminho = hash.split('?')[0].toLowerCase().replace(/(.)\/$/, '$1')
  if (caminho === '' || caminho === '#' || caminho === '#/') return { tipo: 'redirecionar', para: NATAL }
  if (caminho === '#/comissao') return { tipo: 'redirecionar', para: `${NATAL}/admin` }
  if (caminho === '#/entrar') return { tipo: 'entrar' }
  const c = caminho.match(/^#\/convite\/([a-z0-9]+)$/)
  if (c) return { tipo: 'convite', token: c[1] }
  const m = caminho.match(/^#\/r\/([a-z0-9-]+)(\/admin)?$/)
  if (m) return m[2] ? { tipo: 'admin', codigo: m[1] } : { tipo: 'publica', codigo: m[1] }
  return { tipo: 'painel' }
}
