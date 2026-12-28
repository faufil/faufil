import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { OperationMeta } from '@/components/operation-meta'
import type { RouterOutputs } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { StorageBar, formatMegabytes } from './consumption-parts'
import { PINNED, PINNED_TINTED, headCellClass } from './consumption-pinned'
import { PhoneConsumptionList } from './phone-consumption-list'

type Consumption = RouterOutputs['organization']['consumption']

const COUNT_COLUMNS = ['assets', 'pois', 'zones', 'messages', 'photos', 'pdfs', 'layers'] as const
const cell = 'px-4 py-3 text-right tabular-nums'

// One row per Operation the Organisation owns, heaviest first (the server's order), and a
// total without participants: one person can be in several Operations. `instance`: each
// name opens the instance's detail of the Operation, which its manager may not be a member of.
export function ConsumptionTable({
	consumption,
	instance,
}: { consumption: Consumption; instance?: boolean }) {
	const { t, i18n } = useTranslation()
	const column = (key: string) => t(`organizationWorkspace.consumptionPage.columns.${key}`)
	const compact = useCompactLayout()

	if (consumption.operations.length === 0) {
		return (
			<p className="rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
				{t('organizationWorkspace.consumptionPage.empty')}
			</p>
		)
	}
	if (compact) return <PhoneConsumptionList consumption={consumption} instance={instance} />

	return (
		<div className="overflow-x-auto rounded-xl border bg-card">
			<table className="w-full text-sm">
				<thead className="border-b bg-muted/40 text-muted-foreground">
					<tr>
						<th scope="col" className="px-4 py-3 text-left font-medium">
							{column('operation')}
						</th>
						{['participants', ...COUNT_COLUMNS, 'space'].map((key) => (
							<th key={key} scope="col" className={headCellClass(key)}>
								{column(key)}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{consumption.operations.map((row) => (
						<tr key={row.operationId} className="border-b last:border-b-0">
							<th scope="row" className="px-4 py-3 text-left font-normal">
								<div className="flex flex-col items-start gap-1">
									<Link
										to={
											instance
												? '/instance-admin/operations/$operationId'
												: '/operations/$operationId'
										}
										params={{ operationId: row.operationId }}
										className="font-medium text-foreground hover:underline"
									>
										{row.name}
									</Link>
									<OperationMeta status={row.status} type={row.type} />
								</div>
							</th>
							<td className={cell}>{row.participants}</td>
							{COUNT_COLUMNS.map((key) => (
								<td key={key} className={cell}>
									{row[key]}
								</td>
							))}
							<td className={`${cell} ${PINNED}`}>
								<div className="flex flex-col items-end gap-1">
									{formatMegabytes(row.totalBytes, i18n.language)}
									<StorageBar bytes={row} scaleBytes={row.totalBytes} className="h-1.5 w-32" />
								</div>
							</td>
						</tr>
					))}
				</tbody>
				{consumption.operations.length > 1 && (
					<tfoot className="border-t bg-muted/40 font-semibold">
						<tr>
							<th scope="row" className="px-4 py-3 text-left">
								{t('organizationWorkspace.consumptionPage.total')}
							</th>
							<td className={cell} />
							{COUNT_COLUMNS.map((key) => (
								<td key={key} className={cell}>
									{consumption.totals[key]}
								</td>
							))}
							<td className={`${cell} ${PINNED_TINTED}`}>
								{formatMegabytes(consumption.totals.totalBytes, i18n.language)}
							</td>
						</tr>
					</tfoot>
				)}
			</table>
		</div>
	)
}
