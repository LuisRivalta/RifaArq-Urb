export const mesmoConjunto = (a: Set<number> | null, b: Set<number>) =>
  !!a && a.size === b.size && [...b].every((n) => a.has(n))
