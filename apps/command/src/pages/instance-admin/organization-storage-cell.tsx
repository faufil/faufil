import { type StorageGaugeLevel, storageGauge } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'
import { formatMegabytes } from '../organization-workspace/consumption-parts'

const GAUGE_CLASS: Record<StorageGaugeLevel, string> = {
	normal: 'bg-primary',
	warning: 'bg-amber-500',
	full: 'bg-destructive',
}

// The « Espace » column of the Organisation directory (design-refs/1729, 05-instance):
// the size alone, or « 43,1 Mo sur 50 Mo » with a small gauge for a trial.
export function OrganizationStorageCell({
	usedBytes,
	limitBytes,
}: {
	usedBytes: number
	limitBytes: number | null
}) {
	const { t, i18n } = useTranslation()
	const mb = (bytes: number) => formatMegabytes(bytes, i18n.language)

	if (limitBytes === null) {
		return <div className="text-right tabular-nums text-muted-foreground">{mb(usedBytes)}</div>
	}
	const gauge = storageGauge({ usedBytes, limitBytes })
	const label = t('organizationWorkspace.consumptionPage.gaugeValue', {
		used: mb(usedBytes),
		limit: mb(limitBytes),
	})
	return (
		<div
			role="meter"
			aria-label={label}
			aria-valuemin={0}
			aria-valuemax={limitBytes}
			aria-valuenow={Math.min(usedBytes, limitBytes)}
			className="flex flex-col items-end gap-1"
		>
			<span className="whitespace-nowrap tabular-nums text-muted-foreground">{label}</span>
			<div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
				<div
					className={cn('h-full rounded-full', GAUGE_CLASS[gauge.level])}
					style={{ width: `${gauge.ratio * 100}%` }}
				/>
			</div>
		</div>
	)
}
