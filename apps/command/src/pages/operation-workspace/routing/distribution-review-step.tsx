import { useTranslation } from 'react-i18next'

import { DistanceText } from '@/components/distance-text'

import { DistributionPreviewMap, type PreviewMapProps } from './distribution-preview-map'
import type { ProposalView } from './distribution-selection'
import { ProposalCard } from './proposal-card'
import type { ManualOrders } from './use-manual-orders'
import { WarningBox } from './warning-box'

type ReviewStepProps = Omit<PreviewMapProps, 'cards' | 'unassigned'> & {
	view: ProposalView
	// The orders changed by hand, by Moyen.
	ordering: Pick<ManualOrders, 'orders' | 'reorder' | 'restore'>
}

export function DistributionReviewStep({ view, ordering, ...map }: ReviewStepProps) {
	const { t, i18n } = useTranslation()
	const formatTime = (time: number) =>
		new Date(time).toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
	const badge = 'rounded-full bg-muted px-2 py-0.5 text-xs'
	// An order changed by hand has no times yet, or none at all: « — » instead.
	const unknown = view.cards.some((card) => {
		const status = ordering.orders.get(card.assetId)?.times.status
		return status !== undefined && status !== 'ok'
	})

	return (
		<div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto border-y md:grid-cols-[22rem_1fr] md:overflow-hidden">
			<section className="flex min-h-0 flex-col gap-2 overflow-y-auto px-4 py-3 md:border-r">
				<div className="flex items-baseline justify-between gap-2">
					<h3 className="text-base font-semibold">
						{t('workspace.routing.distribution.proposal')}
					</h3>
					<span className="text-xs text-muted-foreground">
						{t('workspace.routing.distribution.moyenCount', { count: view.cards.length })} ·{' '}
						{t('workspace.routing.distribution.poiCount', { count: view.poiCount })}
					</span>
				</div>
				<div className="flex flex-wrap gap-1.5">
					{(view.estimatedEnd !== null || unknown) && (
						<span className={badge}>
							{t('workspace.routing.estimatedEnd', {
								time: view.estimatedEnd === null ? '—' : formatTime(view.estimatedEnd),
							})}
						</span>
					)}
					{view.distanceMeters !== null ? (
						<DistanceText className={badge} meters={view.distanceMeters} />
					) : (
						unknown && <span className={badge}>—</span>
					)}
					<span className={badge}>
						{t('workspace.routing.distribution.changeCount', { count: view.changeCount })}
					</span>
				</div>

				{view.cards.map((card) => (
					<ProposalCard
						key={card.assetId}
						card={card}
						color={map.colors.get(card.assetId)}
						orderStatus={ordering.orders.get(card.assetId)?.times.status ?? null}
						onReorder={(poiIds) => ordering.reorder(card.assetId, poiIds)}
						onRestore={() => ordering.restore(card.assetId)}
					/>
				))}

				{/* Why a Moyen was left out comes before the POI it leaves without one. */}
				<WarningBox
					title={t('workspace.routing.distribution.excluded', { count: view.excluded.length })}
					entries={view.excluded.map((entry) => ({
						key: entry.assetId,
						name: entry.name,
						reason: t(`workspace.routing.distribution.excludedReason.${entry.reason}`),
					}))}
				/>
				<WarningBox
					title={t('workspace.routing.distribution.unassigned', { count: view.unassigned.length })}
					entries={view.unassigned.map((entry) => ({
						key: entry.poiId,
						name: entry.name,
						reason: t(`workspace.routing.distribution.unassignedReason.${entry.reason}`),
					}))}
				/>
			</section>
			<div className="min-h-64">
				<DistributionPreviewMap cards={view.cards} unassigned={view.unassigned} {...map} />
			</div>
		</div>
	)
}
