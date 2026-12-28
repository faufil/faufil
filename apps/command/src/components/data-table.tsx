import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export type DataTableColumn<Row> = {
	key: string
	header: ReactNode
	cell: (row: Row) => ReactNode
	// `number` aligns the header and the cells on the right, with tabular figures.
	kind?: 'text' | 'number'
	className?: string
}

// The list of every Administration d'instance page (mockups admin-01 to
// admin-12): a real <table> so each header sits over its column, `<th scope="col">`
// headers, numbers aligned on the right, and an optional ⋯ column whose header
// carries an accessible name (`actionsLabel`) even though it shows nothing.
// The ⋯ column comes with its accessible name or not at all: an empty <th> fails axe.
type RowActions<Row> =
	| { actions: (row: Row) => ReactNode; actionsLabel: string }
	| { actions?: undefined; actionsLabel?: undefined }

export function DataTable<Row>({
	columns,
	rows,
	rowKey,
	actions,
	actionsLabel,
	empty,
	className,
}: {
	columns: readonly DataTableColumn<Row>[]
	rows: readonly Row[]
	rowKey: (row: Row) => string
	// One row under the headers when there is nothing to list (mockup admin-03).
	empty?: ReactNode
	className?: string
} & RowActions<Row>) {
	return (
		<div className={cn('overflow-x-auto rounded-xl border bg-card', className)}>
			<table className="w-full border-collapse text-sm">
				<thead className="bg-muted">
					<tr>
						{columns.map((column) => (
							<th
								key={column.key}
								scope="col"
								className={cn(
									'whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold text-foreground',
									column.kind === 'number' && 'text-right',
									column.className,
								)}
							>
								{column.header}
							</th>
						))}
						{actions && (
							<th scope="col" className="w-12 px-2 py-2.5">
								<span className="sr-only">{actionsLabel}</span>
							</th>
						)}
					</tr>
				</thead>
				<tbody>
					{rows.length === 0 && empty && (
						<tr className="border-t">
							<td
								colSpan={columns.length + (actions ? 1 : 0)}
								className="px-4 py-2.5 text-muted-foreground italic"
							>
								{empty}
							</td>
						</tr>
					)}
					{rows.map((row) => (
						<tr key={rowKey(row)} className="border-t">
							{columns.map((column) => (
								<td
									key={column.key}
									className={cn(
										'px-4 py-2.5 align-middle',
										column.kind === 'number' && 'text-right tabular-nums',
										column.className,
									)}
								>
									{column.cell(row)}
								</td>
							))}
							{actions && <td className="px-2 py-2.5 text-right">{actions(row)}</td>}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	)
}
