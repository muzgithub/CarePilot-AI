/** Responsive table: horizontal scroll on tablet, card stack on mobile. */
export default function ResponsiveDataTable({
  columns,
  rows,
  loading = false,
  emptyMessage = 'No data yet',
  getRowKey = (row, i) => row.id || i,
  mobileTitle = (row) => row.title || row.name || row.id,
}) {
  if (loading) {
    return (
      <div className="cp-card space-y-3 p-5" aria-busy="true" aria-label="Loading records">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="h-10 animate-pulse rounded-lg"
            style={{ background: 'var(--cp-surface-2)' }}
          />
        ))}
      </div>
    )
  }

  if (!rows?.length) {
    return (
      <div className="cp-table-empty cp-card px-4 py-10 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
        {emptyMessage}
      </div>
    )
  }

  return (
    <>
      <div className="cp-table-wrap cp-card cp-table-desktop">
        <table className="cp-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key}>{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={getRowKey(row, i)}>
                {columns.map((col) => (
                  <td key={col.key}>{col.render ? col.render(row) : row[col.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cp-table-cards cp-table-mobile">
        {rows.map((row, i) => (
          <article key={getRowKey(row, i)} className="cp-table-card cp-card p-4">
            <p className="cp-table-card-title">{mobileTitle(row)}</p>
            <dl className="cp-table-card-grid">
              {columns.map((col) => (
                <div key={col.key}>
                  <dt>{col.label}</dt>
                  <dd>{col.render ? col.render(row) : row[col.key]}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </>
  )
}
