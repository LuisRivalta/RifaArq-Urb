export const TOTAL_NUMEROS = 270

export type ParseResult = { ok: true; numeros: number[] } | { ok: false; erro: string }

export function parseNumeros(texto: string): ParseResult {
  const partes = texto.split(/[\s,;]+/).filter(Boolean)
  if (partes.length === 0) return { ok: false, erro: 'Informe ao menos um número.' }
  const set = new Set<number>()
  for (const p of partes) {
    const n = Number(p)
    if (!/^\d+$/.test(p) || n < 1 || n > TOTAL_NUMEROS) {
      return { ok: false, erro: `Número inválido: ${p} (use de 1 a ${TOTAL_NUMEROS}).` }
    }
    set.add(n)
  }
  return { ok: true, numeros: [...set].sort((a, b) => a - b) }
}
