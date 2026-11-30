export function Grade({ vendidos, total, contador = true }: { vendidos: Set<number>; total: number; contador?: boolean }) {
  return (
    <section aria-label="Números da rifa">
      <div className="grade-topo">
        {contador && (
          <p className="contador">
            {vendidos.size} de {total} vendidos
          </p>
        )}
        <p className="legenda" aria-hidden="true">
          <span><span className="sw" /> livre</span>
          <span><span className="sw vendido" /> vendido</span>
        </p>
      </div>
      <ol className="grade">
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1
          const v = vendidos.has(n)
          return (
            <li
              key={n}
              id={`lote-${n}`}
              className={v ? 'lote vendido' : 'lote'}
              aria-label={`Número ${n}, ${v ? 'vendido' : 'livre'}`}
            >
              {n}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
