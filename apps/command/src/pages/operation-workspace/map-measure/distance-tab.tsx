import { formatDistanceMeters } from '@faufil/domain'
import { Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import type { MeasureMode, MeasureSummary } from './measure-model'
import { MeasureSegmented } from './measure-segmented'
import { formatTravelDuration } from './travel-duration'
import type { MapMeasure } from './use-map-measure'

export const DISTANCE_MODES: { mode: MeasureMode; key: string }[] = [
	{ mode: 'crow', key: 'modeCrow' },
	{ mode: 'foot', key: 'modeFoot' },
	{ mode: 'car', key: 'modeCar' },
]

export function Total({ summary }: { summary: MeasureSummary }) {
	const { t, i18n } = useTranslation()
	if (summary.unavailable) {
		return <p className="text-sm text-muted-foreground">{t('workspace.map.measure.unavailable')}</p>
	}
	const distance =
		summary.totalMeters == null ? '…' : formatDistanceMeters(summary.totalMeters, i18n.language)
	return (
		<div className="flex items-baseline gap-2.5" data-testid="map-measure-total">
			<span className="font-heading text-[28px] leading-tight font-semibold tabular-nums">
				{summary.atLeast ? t('workspace.map.measure.atLeast', { distance }) : distance}
			</span>
			{summary.totalSeconds != null && (
				<span className="text-[15px] text-muted-foreground tabular-nums">
					{formatTravelDuration(t, summary.totalSeconds)}
				</span>
			)}
		</div>
	)
}

export function legValue(
	leg: MeasureSummary['legs'][number] | undefined,
	t: (key: string) => string,
	locale: string,
) {
	if (!leg) return ''
	if (leg.state === 'noPath') return t('workspace.map.measure.noPath')
	return leg.distanceMeters == null ? '' : formatDistanceMeters(leg.distanceMeters, locale)
}

// The Distance tab: the points clicked, each leg and the total.
export function DistanceTab({ measure }: { measure: MapMeasure }) {
	const { t, i18n } = useTranslation()
	const { placed, summary } = measure
	return (
		<div className="flex flex-col gap-3 p-3">
			<MeasureSegmented modes={DISTANCE_MODES} value={measure.mode} onChange={measure.setMode} />
			{placed.length === 0 ? (
				<p className="my-1.5 text-sm text-muted-foreground">{t('workspace.map.measure.empty')}</p>
			) : (
				<>
					<Total summary={summary} />
					<ol className="flex flex-col" data-testid="map-measure-points">
						{placed.map((point, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: a point is its place in the list.
							<li key={index} className="flex min-h-[30px] items-center gap-2 text-[13.5px]">
								<span className="flex size-[18px] flex-none items-center justify-center rounded-full bg-foreground text-[11px] font-bold text-background">
									{index + 1}
								</span>
								<span className="min-w-0 flex-1 truncate">
									{point.name ?? t('workspace.map.measure.point', { n: index + 1 })}
								</span>
								<span className="whitespace-nowrap text-muted-foreground tabular-nums">
									{index > 0 && legValue(summary.legs[index - 1], t, i18n.language)}
								</span>
							</li>
						))}
					</ol>
					<div className="flex gap-2">
						<Button
							variant="outline"
							size="sm"
							onClick={measure.removeLast}
							title={t('workspace.map.measure.undoHint')}
						>
							<Undo2 />
							{t('workspace.map.measure.undo')}
						</Button>
						<Button variant="outline" size="sm" onClick={measure.clear}>
							{t('workspace.map.measure.clear')}
						</Button>
					</div>
				</>
			)}
		</div>
	)
}
