import { storageGauge } from '@faufil/domain'
import { useQuery } from '@tanstack/react-query'
import { AlertCircle, AlertTriangle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { STORAGE_PARTS, StorageBar, formatMegabytes } from './consumption-parts'
import { ConsumptionTable } from './consumption-table'
import { SettingsPageHead } from './organization-settings-parts'

type Consumption = RouterOutputs['organization']['consumption']

// The Consommation page (design-refs/1729, 02-consommation and 03-essai). Admin-only,
// like the procedure behind it.
export function ConsumptionPanel({ organizationId }: { organizationId: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data } = useQuery(trpc.organization.consumption.queryOptions({ id: organizationId }))

	return (
		<div className="flex flex-col gap-6">
			<SettingsPageHead
				title={t('organizationWorkspace.nav.consumption')}
				subtitle={t('organizationWorkspace.consumptionPage.subtitle')}
			/>
			{data && (
				<>
					<ConsumptionSummary consumption={data} />
					<ConsumptionTable consumption={data} />
				</>
			)}
		</div>
	)
}

export function ConsumptionSummary({ consumption }: { consumption: Consumption }) {
	const { t, i18n } = useTranslation()
	const mb = (bytes: number) => formatMegabytes(bytes, i18n.language)
	const { totals, limitBytes } = consumption
	const counts = [
		{ key: 'operationCount', count: consumption.operationCount },
		{ key: 'peopleCount', count: consumption.peopleCount },
		{ key: 'assetCount', count: totals.assets },
	] as const

	return (
		<section className="flex flex-col gap-5 rounded-xl border bg-card p-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<div className="flex flex-col gap-1">
					<p className="flex items-baseline gap-2">
						<span className="text-4xl font-semibold tabular-nums">{mb(totals.totalBytes)}</span>
						{limitBytes !== null && (
							<span className="text-xl text-muted-foreground">
								{t('organizationWorkspace.consumptionPage.ofLimit', { limit: mb(limitBytes) })}
							</span>
						)}
					</p>
					<p className="text-sm text-muted-foreground">
						{t(
							limitBytes === null
								? 'organizationWorkspace.consumptionPage.used'
								: 'organizationWorkspace.consumptionPage.trialUsed',
						)}
					</p>
				</div>
				{limitBytes === null ? (
					<dl className="flex gap-10">
						{counts.map(({ key, count }) => (
							<div key={key} className="flex flex-col-reverse">
								<dt className="text-sm text-muted-foreground">
									{t(`organizationWorkspace.consumptionPage.${key}`, { count })}
								</dt>
								<dd className="text-2xl font-semibold tabular-nums">{count}</dd>
							</div>
						))}
					</dl>
				) : (
					<TrialStatus usedBytes={totals.totalBytes} limitBytes={limitBytes} />
				)}
			</div>

			{limitBytes === null ? (
				<StorageBar bytes={totals} scaleBytes={totals.totalBytes} className="h-3" />
			) : (
				<div
					role="meter"
					aria-label={t('organizationWorkspace.consumptionPage.trialUsed')}
					aria-valuemin={0}
					aria-valuemax={limitBytes}
					aria-valuenow={Math.min(totals.totalBytes, limitBytes)}
					aria-valuetext={t('organizationWorkspace.consumptionPage.gaugeValue', {
						used: mb(totals.totalBytes),
						limit: mb(limitBytes),
					})}
				>
					<StorageBar bytes={totals} scaleBytes={limitBytes} className="h-3" />
				</div>
			)}

			<ul className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
				{STORAGE_PARTS.map((part) => (
					<li key={part.key} className="flex items-center gap-2">
						<span aria-hidden="true" className={`size-3 rounded-sm ${part.color}`} />
						<span>{t(`organizationWorkspace.consumptionPage.${part.label}`)}</span>
						<span className="text-muted-foreground tabular-nums">{mb(totals[part.key])}</span>
					</li>
				))}
			</ul>
		</section>
	)
}

// The room left, in words and with an icon from 80 %: the color is never the only signal.
function TrialStatus({ usedBytes, limitBytes }: { usedBytes: number; limitBytes: number }) {
	const { t, i18n } = useTranslation()
	const gauge = storageGauge({ usedBytes, limitBytes })
	const remaining = t('organizationWorkspace.consumptionPage.remaining', {
		size: formatMegabytes(gauge.remainingBytes, i18n.language),
		count: gauge.photosLeft,
	})

	if (gauge.level === 'normal') {
		return <p className="py-2 text-sm text-muted-foreground">{remaining}</p>
	}
	const full = gauge.level === 'full'
	const Icon = full ? AlertCircle : AlertTriangle
	return (
		<p
			className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${
				full
					? 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200'
					: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
			}`}
		>
			<Icon className="size-4 shrink-0" aria-hidden="true" />
			{full ? t('organizationWorkspace.consumptionPage.full') : remaining}
		</p>
	)
}
