import type { ReactNode } from 'react'

export type ReadOnlyValue = { label: string; value: ReactNode }

// Settings someone may not change, shown as values to read (design-refs/2280,
// 06-operation-cloturee): the name on the left, its value on the right, no field.
export function ReadOnlyValues({ rows }: { rows: ReadOnlyValue[] }) {
	return (
		<dl className="divide-y divide-border rounded-xl border border-border bg-card">
			{rows.map((row) => (
				<div key={row.label} className="flex items-center justify-between gap-4 px-5 py-3.5">
					<dt className="text-sm font-semibold">{row.label}</dt>
					<dd className="text-right text-sm">{row.value}</dd>
				</div>
			))}
		</dl>
	)
}
