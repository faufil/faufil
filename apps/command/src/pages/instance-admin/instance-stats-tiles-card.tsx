import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Card, CardContent } from '@/components/ui/card'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { MetricCurve } from './metric-curve'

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

// The four number tuiles, second encart of the Vue d'ensemble
// (docs/design-refs/administration-d-instance/renders/02-tuiles.png), between "À
// traiter" and "Adoption par Organisation".
export function InstanceStatsTilesCard() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data, isLoading } = useQuery(
		trpc.instanceAdmin.getStats.queryOptions(undefined, {
			refetchInterval: STATS_TILES_REFRESH_INTERVAL_MS,
		}),
	)

	if (isLoading || !data) {
		return (
			<div
				data-testid="instance-stats-tiles"
				className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5"
			>
				<p className="text-sm text-muted-foreground">{t('instanceAdmin.overview.tiles.loading')}</p>
			</div>
		)
	}

	const silentAssets = data.assets.total - data.assets.fresh

	return (
		<div
			data-testid="instance-stats-tiles"
			className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-5"
		>
			<Tile
				testId="instance-stats-tile-organizations"
				label={t('instanceAdmin.overview.tiles.organizations.label')}
				value={data.organizations.total}
				sparkline={<MetricCurve points={data.organizations.series.map((point) => point.value)} />}
				bottomLine={t('instanceAdmin.overview.tiles.variation', {
					count: data.organizations.createdLast30Days,
				})}
				bottomLineClassName="text-primary"
			/>
			<Tile
				testId="instance-stats-tile-users"
				label={t('instanceAdmin.overview.tiles.users.label', { count: data.users.active })}
				value={data.users.total}
				sparkline={<MetricCurve points={data.users.series.map((point) => point.value)} />}
				bottomLine={t('instanceAdmin.overview.tiles.variation', {
					count: data.users.createdLast30Days,
				})}
				bottomLineClassName="text-primary"
			/>
			<Tile
				testId="instance-stats-tile-operations"
				label={t('instanceAdmin.overview.tiles.operations.label', {
					count: data.operations.byStatus.PREPARING,
				})}
				value={data.operations.byStatus.ACTIVE}
				sparkline={<MetricCurve points={data.operations.series.map((point) => point.value)} />}
				bottomLine={t('instanceAdmin.overview.tiles.variation', {
					count: data.operations.createdLast30Days,
				})}
				bottomLineClassName="text-primary"
			/>
			<Tile
				testId="instance-stats-tile-assets"
				label={t('instanceAdmin.overview.tiles.assets.label')}
				value={data.assets.fresh}
				mutedValue={t('instanceAdmin.overview.tiles.assets.total', { count: data.assets.total })}
				sparkline={
					<MetricCurve
						points={data.assets.freshSeries.map((point) => point.value)}
						strokeClassName="stroke-warning"
					/>
				}
				bottomLine={
					silentAssets > 0
						? t('instanceAdmin.overview.tiles.assets.silent', { count: silentAssets })
						: t('instanceAdmin.overview.tiles.assets.allFresh')
				}
				bottomLineClassName={
					silentAssets > 0 ? 'text-warning-foreground dark:text-warning' : 'text-primary'
				}
			/>
		</div>
	)
}
