import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { OperationMeta } from '@/components/operation-meta'
import type { RouterOutputs } from '@/lib/trpc'

import { StorageBar, formatMegabytes } from './consumption-parts'

type Consumption = RouterOutputs['organization']['consumption']

const COUNTS = [
	'participants',
	'assets',
	'pois',
	'zones',
	'messages',
	'photos',
	'pdfs',
	'layers',
] as const

// The Consommation table on a phone: one block per Operation, its space and
// its bar on top, the counts in two columns under it, then the total.
export function PhoneConsumptionList({
	consumption,
	instance,
}: { consumption: Consumption; instance?: boolean }) {
	const { t, i18n } = useTranslation()
	const column = (key: string) => t(`organizationWorkspace.consumptionPage.columns.${key}`)
	const counts = (values: Partial<Record<(typeof COUNTS)[number], number>>) => (
		<dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
			{COUNTS.filter((key) => values[key] !== undefined).map((key) => (
				<div key={key} className="flex justify-between gap-2">
					<dt className="text-muted-foreground">{column(key)}</dt>
					<dd className="tabular-nums">{values[key]}</dd>
				</div>
			))}
		</dl>
	)

	return (
		<ul className="flex flex-col divide-y rounded-xl border bg-card">
			{consumption.operations.map((row) => (
				<li key={row.operationId} className="flex flex-col gap-2.5 px-4 py-3.5">
					<div className="flex items-start justify-between gap-3">
						<div className="flex min-w-0 flex-col items-start gap-1">
							<Link
								to={
									instance ? '/instance-admin/operations/$operationId' : '/operations/$operationId'
								}
								params={{ operationId: row.operationId }}
								className="font-medium text-foreground hover:underline"
							>
								{row.name}
							</Link>
							<OperationMeta status={row.status} type={row.type} />
						</div>
						<div className="flex shrink-0 flex-col items-end gap-1 text-sm tabular-nums">
							{formatMegabytes(row.totalBytes, i18n.language)}
							<StorageBar bytes={row} scaleBytes={row.totalBytes} className="h-1.5 w-20" />
						</div>
					</div>
					{counts(row)}
				</li>
			))}
			{consumption.operations.length > 1 && (
				<li className="flex flex-col gap-2.5 bg-muted/40 px-4 py-3.5 font-semibold">
					<div className="flex justify-between gap-3">
						<span>{t('organizationWorkspace.consumptionPage.total')}</span>
						<span className="tabular-nums">
							{formatMegabytes(consumption.totals.totalBytes, i18n.language)}
						</span>
					</div>
					{/* No participants in the total: one person can be in several Operations. */}
					{counts({ ...consumption.totals, participants: undefined })}
				</li>
			)}
		</ul>
	)
}
