import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { HelpHint } from '@/components/ui/help-hint'

import { DeleteAllToursDialog } from './delete-all-tours-dialog'
import { FreePoisLink } from './free-pois-link'
import { TourCard } from './tour-card'
import { type RoutingPanelProps, useRoutingPanel } from './use-routing-panel'

export type { RoutingPanelProps }

export function RoutingPanel({
	operationId,
	assets,
	canManage,
	onCenter,
	onNewRouting,
}: RoutingPanelProps) {
	const { t } = useTranslation()
	const panel = useRoutingPanel(operationId, assets)
	const { cards, colors, freePoiCount, formatTime } = panel
	const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)

	return (
		<div className="flex h-full flex-col">
			<div className="flex flex-col gap-2 border-b px-4 py-3">
				<div className="flex items-center justify-between gap-2">
					<span className="flex items-center gap-1.5 text-sm font-semibold">
						{t('workspace.routing.title')}
						<HelpHint i18nKey="workspace.routing.help" />
					</span>
					{canManage && (
						<Button size="sm" onClick={() => onNewRouting()}>
							{t('workspace.routing.newRouting')}
						</Button>
					)}
				</div>
				{cards.length > 0 && <p className="text-sm text-muted-foreground">{panel.summary}</p>}
				{!canManage && (
					<p className="text-xs text-muted-foreground">{t('workspace.routing.readOnly')}</p>
				)}
			</div>

			<div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2.5">
				<QueryState
					isLoading={panel.isLoading}
					isError={panel.isError}
					isEmpty={cards.length === 0}
					onRetry={() => void panel.refetch()}
					loadingLabel={t('common.loading')}
					errorLabel={t('workspace.routing.loadError')}
					emptyLabel={t('workspace.routing.empty')}
				/>
				{cards.map((card) => (
					<TourCard
						key={card.assetId}
						card={card}
						color={colors.get(card.assetId)}
						canManage={canManage}
						pending={panel.pending}
						formatTime={formatTime}
						onCenter={() => onCenter(card.points.flatMap((point) => point.position ?? []))}
						onDelete={() => panel.deleteTour(card.assetId)}
						onReorder={(stopIds) => panel.reorder(card.assetId, stopIds)}
						onAdvance={() => panel.advance(card.assetId)}
						onAddPois={() => onNewRouting(card.assetId)}
					/>
				))}
				<div className="flex items-center justify-between gap-2 pt-1 text-sm">
					{freePoiCount > 0 ? (
						<FreePoisLink operationId={operationId} count={freePoiCount} />
					) : (
						<span />
					)}
					{canManage && panel.hasStops && (
						<button
							type="button"
							className="text-destructive hover:underline"
							onClick={() => setConfirmDeleteAll(true)}
						>
							{t('workspace.routing.deleteAll')}
						</button>
					)}
				</div>
			</div>

			<DeleteAllToursDialog
				open={confirmDeleteAll}
				onOpenChange={setConfirmDeleteAll}
				pending={panel.deleteAllPending}
				onConfirm={panel.deleteAll}
			/>
		</div>
	)
}
