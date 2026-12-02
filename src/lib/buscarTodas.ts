type Pagina<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

/** O PostgREST devolve no máximo 1000 linhas por consulta: busca página a página até acabar.
 *  A consulta precisa de ordem estável (ex.: .order('numero')) para as páginas não se cruzarem. */
export async function buscarTodas<T>(pagina: (de: number, ate: number) => Pagina<T>, tamanho = 1000) {
  const todas: T[] = []
  for (let de = 0; ; de += tamanho) {
    const { data, error } = await pagina(de, de + tamanho - 1)
    if (error) return { data: null, error }
    todas.push(...(data ?? []))
    if ((data?.length ?? 0) < tamanho) return { data: todas, error: null }
  }
}
