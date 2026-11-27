/** Inteiro uniforme em [0, tamanho), com rejeição para evitar viés de módulo. */
export function sortearIndice(tamanho: number): number {
  if (!Number.isInteger(tamanho) || tamanho < 1) throw new Error('tamanho deve ser inteiro >= 1')
  const limite = 2 ** 32 - (2 ** 32 % tamanho)
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limite)
  return buf[0] % tamanho
}
