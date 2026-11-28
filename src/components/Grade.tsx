export function Grade({ vendidos, total }: { vendidos: Set<number>; total: number }) {
  return (
    <section aria-label="Planta dos lotes">
      <p className="contador">
        {vendidos.size} de {total} vendidos
      </p>
      <ol className="grade">
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1
          const v = vendidos.has(n)
          return (
            <li
              key={n}
              className={v ? 'lote vendido' : 'lote'}
              aria-label={`Número ${n}, ${v ? 'vendido' : 'livre'}`}
            >
              {n}
            </li>
          )
        })}
      </ol>
      <p className="legenda" aria-hidden="true">
        <span><span className="sw" /> livre</span>
        <span><span className="sw vendido" /> vendido</span>
      </p>
    </section>
  )
}
