import { cn } from '../../lib/utils';

export function DataTable({ columns, rows, keyField = '_id', empty, loading, onRowClick, className, rowClassName, footer }) {
  if (loading) {
    return (
      <div className="space-y-2 p-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton h-11 w-full rounded-lg" />
        ))}
      </div>
    );
  }
  if (!rows?.length) return empty || null;

  const renderCell = (col, row) => (col.render ? col.render(row) : row[col.key] ?? '—');

  return (
    <>
      {/* Mobile: readable key/value cards instead of a sideways-scrolling table. */}
      <div className={cn('space-y-2 sm:hidden', className)}>
        {rows.map((row, idx) => (
          <div
            key={row[keyField] || idx}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className={cn(
              'rounded-xl border border-navy-100 bg-white p-3 shadow-sm',
              onRowClick && 'cursor-pointer active:bg-navy-50',
              rowClassName?.(row),
              row._rowClass
            )}
          >
            {columns.map((col) => (
              <div key={col.key} className="flex items-start justify-between gap-3 border-b border-navy-50 py-2 last:border-0 last:pb-0 first:pt-0">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-navy-400">{col.header}</span>
                <div className={cn('min-w-0 text-right text-[13px] text-navy-800', col.align === 'left' && 'text-left')}>
                  {renderCell(col, row)}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Tablet and desktop: full table with horizontal scroll as a fallback. */}
      <div className={cn('hidden w-full overflow-x-auto sm:block', className)}>
        <table className="w-full min-w-[640px] border-collapse text-left">
          <thead>
            <tr className="border-b border-navy-100 bg-navy-50/60">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={cn(
                    'whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase tracking-wider text-navy-500',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                    col.className
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={row[keyField] || idx}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  'border-b border-navy-100/70 transition last:border-0 hover:bg-navy-50/50',
                  onRowClick && 'cursor-pointer',
                  rowClassName?.(row),
                  row._rowClass
                )}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3 text-sm text-navy-700 align-middle',
                      col.align === 'right' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.className
                    )}
                  >
                    {renderCell(col, row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
    </>
  );
}
