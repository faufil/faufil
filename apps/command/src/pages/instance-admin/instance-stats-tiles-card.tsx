import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

// The same 30 s cadence as the rest of the Vue d'ensemble.
const STATS_TILES_REFRESH_INTERVAL_MS = 30_000

export function Tile({
	testId,
	label,
	value,
	mutedValue,
	sparkline,
	bottomLine,
	bottomLineClassName,
}: {
	testId: string
	label: React.ReactNode
	value: number | string
	mutedValue?: string
	sparkline?: React.ReactNode
	bottomLine: string
	bottomLineClassName: string
}) {
	return (
		<Card data-testid={testId}>
			<CardContent className="flex flex-col gap-2">
				<span className="text-sm text-muted-foreground">{label}</span>
				<div className="flex items-end justify-between gap-2">
					<span className="text-3xl font-semibold tabular-nums">
						{value}
						{mutedValue && (
							<span className="ml-1 text-lg font-normal text-muted-foreground">{mutedValue}</span>
						)}
					</span>
					{sparkline}
				</div>
				<span className={cn('text-sm', bottomLineClassName)}>{bottomLine}</span>
			</CardContent>
		</Card>
	)
}

export function BandCell({
	testId,
	label,
	value,
	mutedValue,
	line,
	lineClassName = 'text-muted-foreground',
}: {
	testId: string
	label: React.ReactNode
	value: number
	mutedValue?: string
	line: string
	lineClassName?: string
}) {
	return (
		<div data-testid={testId} className="flex flex-col gap-1 px-5 py-4">
			<span className="text-sm text-muted-foreground">{label}</span>
			<span className="text-3xl font-semibold tabular-nums">
				{value}
				{mutedValue && <span className="ml-1.5 text-lg text-muted-foreground">{mutedValue}</span>}
			</span>
			<span className={cn('text-sm', lineClassName)}>{line}</span>
		</div>
	)
}

// The four numbers of the Vue d'ensemble, one band without curves (mockup 01-main), between
// « À traiter » and « Opérations ouvertes ».
export function InstanceStatsTilesCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data } = useQuery(
		trpc.instanceAdmin.getStats.queryOptions(undefined, {
			refetchInterval: STATS_TILES_REFRESH_INTERVAL_MS,
		}),
	)
	const tiles = 'instanceAdmin.overview.tiles'
	if (!data) {
		return (
			<Card data-testid="instance-stats-tiles" className="px-5 py-4">
				<p className="text-sm text-muted-foreground">{t(`${tiles}.loading`)}</p>
			</Card>
		)
	}
	const silentAssets = data.assets.total - data.assets.fresh
	return (
		<Card
			data-testid="instance-stats-tiles"
			className="grid gap-0 divide-y py-0 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
		>
			<BandCell
				testId="instance-stats-tile-organizations"
				label={t(`${tiles}.organizations.label`)}
				value={data.organizations.total}
				line={t(`${tiles}.variation`, { count: data.organizations.createdLast30Days })}
			/>
			<BandCell
				testId="instance-stats-tile-users"
				label={t(`${tiles}.users.label`, { count: data.users.active })}
				value={data.users.total}
				line={t(`${tiles}.variation`, { count: data.users.createdLast30Days })}
			/>
			<BandCell
				testId="instance-stats-tile-operations"
				label={t(`${tiles}.operations.label`, { count: data.operations.byStatus.PREPARING })}
				value={data.operations.byStatus.ACTIVE}
				line={t(`${tiles}.variation`, { count: data.operations.createdLast30Days })}
			/>
			<BandCell
				testId="instance-stats-tile-assets"
				label={t(`${tiles}.assets.label`)}
				value={data.assets.fresh}
				mutedValue={t(`${tiles}.assets.total`, { count: data.assets.total })}
				line={
					silentAssets > 0
						? t(`${tiles}.assets.silent`, { count: silentAssets })
						: t(`${tiles}.assets.allFresh`)
				}
				lineClassName={silentAssets > 0 ? 'text-warning-foreground dark:text-warning' : undefined}
			/>
		</Card>
	)
}
