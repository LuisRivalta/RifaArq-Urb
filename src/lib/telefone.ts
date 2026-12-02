// Login por celular sem SMS: o número vira um e-mail interno que ninguém vê.
// Quem digitar um e-mail (contas antigas) continua entrando com ele.
const DOMINIO = '@tel.lotedasorte.app'

export function paraLogin(valor: string): string | null {
  const v = valor.trim()
  if (v.includes('@')) return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v.toLowerCase() : null
  // zeros à esquerda vêm do jeito de discar (0 11..., 0055 11...)
  let d = v.replace(/\D/g, '').replace(/^0+/, '')
  if (d.length === 10 || d.length === 11) d = '55' + d
  return (d.length === 12 || d.length === 13) && d.startsWith('55') ? d + DOMINIO : null
}

export function mostrar(email: string): string {
  if (!email?.endsWith(DOMINIO)) return email ?? ''
  const d = email.slice(0, -DOMINIO.length).replace(/^55/, '')
  return d.length === 11
    ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
    : d.length === 10
      ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
      : d
}
