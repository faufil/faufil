import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'

import { PhoneDistributionDialog } from '../phone/phone-distribution-dialog'
import { useWorkspaceLayout } from '../phone/phone-layout'
import { DialogHeaderBar, FooterAction, FooterStatus } from './distribution-dialog-parts'
import { DistributionReviewStep } from './distribution-review-step'
import { DistributionSelectStep } from './distribution-select-step'
import type { MoyenInput } from './moyen-rows'
import { REORDERING_ATTRIBUTE } from './proposal-card'
import { type DistributionFlow, useDistributionFlow } from './use-distribution-flow'

export interface DistributionDialogProps {
	operationId: string
	moyens: MoyenInput[]
	teams: { id: string; name: string }[]
	poiTypes: { id: string; name: string; color: string }[]
	// « Ajouter des POI à cette Tournée »: only this Moyen is ticked.
	assetId?: string
	onClose: () => void
}

export type DistributionViewProps = Pick<
	DistributionDialogProps,
	'teams' | 'poiTypes' | 'onClose'
> & {
	flow: DistributionFlow
}

// « Nouveau routage »: choose, then check the proposal and apply it.
// Mounted while open, so every opening starts from a fresh selection. A phone shows its own
// steps over the same state, kept here: crossing 768 px loses no choice.
export function DistributionDialog({
	teams,
	poiTypes,
	onClose,
	...input
}: DistributionDialogProps) {
	const flow = useDistributionFlow({ ...input, onClose })
	const View =
		useWorkspaceLayout() === 'phone' ? PhoneDistributionDialog : DesktopDistributionDialog
	return <View flow={flow} teams={teams} poiTypes={poiTypes} onClose={onClose} />
}

function DesktopDistributionDialog({ flow, teams, poiTypes, onClose }: DistributionViewProps) {
	const { t } = useTranslation()
	const { view } = flow
	const step: 1 | 2 = view ? 2 : 1

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onClose()
			}}
		>
			<DialogContent
				showCloseButton={false}
				// Escape puts back a POI held by its handle, it doesn't close the window.
				onEscapeKeyDown={(event) => {
					if ((event.target as Element | null)?.closest?.(`[${REORDERING_ATTRIBUTE}]`)) {
						event.preventDefault()
					}
				}}
				className="flex h-[min(47.5rem,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-[min(77.5rem,calc(100vw-2rem))]"
			>
				<DialogHeaderBar step={step} />

				{view && (
					<DistributionReviewStep
						view={view}
						ordering={flow.ordering}
						colors={flow.colors}
						starts={flow.starts}
						currentLines={flow.currentLines}
					/>
				)}
				{/* Stays mounted: its filters survive « Retour à la sélection ». */}
				<div className="flex min-h-0 flex-1 flex-col" hidden={view !== null}>
					<DistributionSelectStep
						moyens={flow.rows}
						pois={flow.choices}
						shownMoyens={flow.shownMoyens}
						shownPois={flow.shownPois}
						filters={flow.filters}
						teams={teams}
						poiTypes={poiTypes}
						selectedMoyens={flow.selectedMoyens}
						selectedPois={flow.selectedPois}
						onMoyensChange={flow.setPickedMoyens}
						onPoisChange={flow.setPickedPois}
					/>
				</div>

				<div className="flex flex-wrap items-center gap-3 px-6 py-3.5">
					{view && (
						<Button variant="outline" disabled={flow.applying} onClick={flow.back}>
							{t('workspace.routing.distribution.back')}
						</Button>
					)}
					<div className="min-w-0 flex-1">
						<FooterStatus step={step} {...flow.status} />
					</div>
					<Button variant="ghost" onClick={onClose}>
						{t('common.cancel')}
					</Button>
					<FooterAction
						stale={flow.status.stale}
						reviewing={view !== null}
						canApply={flow.canApply}
						canPropose={flow.canPropose}
						onRecompute={flow.recompute}
						onApply={flow.confirm}
						onPropose={flow.propose}
					/>
				</div>
			</DialogContent>
		</Dialog>
	)
}
