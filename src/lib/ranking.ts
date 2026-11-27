/** Posições de competição (1,1,3) para quantidades já ordenadas de forma decrescente. */
export const posicoes = (qtds: number[]): number[] =>
  qtds.map((q) => qtds.indexOf(q) + 1)
