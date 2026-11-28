export const TOTAL_NUMEROS = 320

export const mesmoConjunto = (a: Set<number> | null, b: Set<number>) =>
  !!a && a.size === b.size && [...b].every((n) => a.has(n))
