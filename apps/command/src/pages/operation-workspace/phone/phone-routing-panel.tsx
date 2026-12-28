import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { HelpHint } from '@/components/ui/help-hint'

import { DeleteAllToursDialog } from '../routing/delete-all-tours-dialog'
import { FreePoisLink } from '../routing/free-pois-link'
import { RoutingPanel } from '../routing/routing-panel'
import { type RoutingPanelProps, useRoutingPanel } from '../routing/use-routing-panel'
import { useWorkspaceLayout } from './phone-layout'
import { PhoneTourCard } from './phone-tour-card'

/** The Routage panel of the current layout. */
export function RoutingPanelFor(props: RoutingPanelProps) {
	const Panel = useWorkspaceLayout() === 'phone' ? PhoneRoutingPanel : RoutingPanel
	return <Panel {...props} />
}

// The Routage panel on a phone, as in the mockup (`11-routage`): the title and
// « Nouveau routage », the summary, then one section per Tournée. Same data and actions as
// `RoutingPanel` on the desktop.
export function PhoneRoutingPanel({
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
			<div className="flex flex-col gap-1.5 border-b px-4 pt-2 pb-3">
				<div className="flex items-center justify-between gap-3">
					<h2 className="flex items-center gap-1.5 font-heading text-xl font-semibold">
						{t('workspace.routing.title')}
						<HelpHint i18nKey="workspace.routing.help" />
					</h2>
					{canManage && (
						<Button className="h-11 px-4 text-base" onClick={() => onNewRouting()}>
							{t('workspace.routing.newRouting')}
						</Button>
					)}
				</div>
				{cards.length > 0 && <p className="text-muted-foreground">{panel.summary}</p>}
				{!canManage && (
					<p className="text-sm text-muted-foreground">{t('workspace.routing.readOnly')}</p>
				)}
			</div>

			<div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-2 pb-4">
				<div className="px-4 empty:hidden">
					<QueryState
						isLoading={panel.isLoading}
						isError={panel.isError}
						isEmpty={cards.length === 0}
						onRetry={() => void panel.refetch()}
						loadingLabel={t('common.loading')}
						errorLabel={t('workspace.routing.loadError')}
						emptyLabel={t('workspace.routing.empty')}
					/>
				</div>
				{cards.map((card) => (
					<PhoneTourCard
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
				{(freePoiCount > 0 || (canManage && panel.hasStops)) && (
					<div className="flex flex-col items-start px-1 pt-2">
						{freePoiCount > 0 && (
							<FreePoisLink operationId={operationId} count={freePoiCount} phone />
						)}
						{canManage && panel.hasStops && (
							<Button
								variant="link"
								className="h-11 text-base text-destructive"
								onClick={() => setConfirmDeleteAll(true)}
							>
								{t('workspace.routing.deleteAll')}
							</Button>
						)}
					</div>
				)}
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
