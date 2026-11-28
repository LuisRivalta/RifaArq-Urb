/** @deprecated Cada rifa tem o seu total; resta só para a área da comissão até a Task 4. */
export const TOTAL_NUMEROS = 320

export const mesmoConjunto = (a: Set<number> | null, b: Set<number>) =>
  !!a && a.size === b.size && [...b].every((n) => a.has(n))
