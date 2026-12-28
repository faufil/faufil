import { X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

import type { DistributionViewProps } from '../routing/distribution-dialog'
import { FooterStatus } from '../routing/distribution-dialog-parts'
import { DistributionPreviewMap } from '../routing/distribution-preview-map'
import type { DistributionFlow } from '../routing/use-distribution-flow'
import { PhoneMoyenPicks, PhonePoiPicks } from './phone-distribution-picks'
import { PhoneDistributionReview } from './phone-distribution-review'

type Step = 1 | 2 | 3
const STEP_NAME = { 1: 'moyens', 2: 'pois', 3: 'proposal' } as const

// « Nouveau routage » on a phone: the whole screen, one step at a time (the
// Moyens, the POI, the proposal). « Retour », what is chosen and the next step stay at the
// bottom. Nothing is sent before « Appliquer »; closing after a choice asks first.
export function PhoneDistributionDialog({ flow, teams, poiTypes, onClose }: DistributionViewProps) {
	const { t } = useTranslation()
	const [pickStep, setPickStep] = useState<1 | 2>(1)
	const [mapOpen, setMapOpen] = useState(false)
	const [confirmClose, setConfirmClose] = useState(false)
	const { view } = flow
	const step: Step = view ? 3 : pickStep
	const requestClose = () => (flow.touched ? setConfirmClose(true) : onClose())

	return (
		<Dialog open onOpenChange={(open) => (open ? null : requestClose())}>
			<DialogContent
				showCloseButton={false}
				data-testid="phone-distribution"
				className="flex flex-col gap-0 overflow-hidden p-0"
			>
				<header className="flex shrink-0 items-center gap-2 border-b py-1 pr-1 pl-4">
					<div className="flex min-w-0 flex-1 flex-col py-1">
						<DialogTitle className="text-lg font-semibold">
							{t('workspace.routing.newRouting')}
						</DialogTitle>
						<DialogDescription aria-live="polite">
							{t('workspace.routing.phone.step', {
								step,
								name: t(`workspace.routing.distribution.${STEP_NAME[step]}`),
							})}
						</DialogDescription>
					</div>
					<button
						type="button"
						aria-label={t('common.close')}
						className="flex size-11 shrink-0 items-center justify-center rounded-md"
						onClick={requestClose}
					>
						<X className="size-5" aria-hidden="true" />
					</button>
				</header>

				<div className="min-h-0 flex-1 overflow-y-auto py-3">
					{/* Both stay mounted: filters and scroll survive « Retour ». */}
					<div hidden={step !== 1}>
						<PhoneMoyenPicks flow={flow} teams={teams} />
					</div>
					<div hidden={step !== 2}>
						<PhonePoiPicks flow={flow} poiTypes={poiTypes} />
					</div>
					{view && (
						<PhoneDistributionReview flow={flow} view={view} onShowMap={() => setMapOpen(true)} />
					)}
				</div>

				<PhoneDistributionFooter
					flow={flow}
					step={step}
					onBack={() => (step === 3 ? flow.back() : setPickStep(1))}
					onNext={() => setPickStep(2)}
				/>

				{view && mapOpen && (
					<section
						aria-label={t('workspace.routing.distribution.preview')}
						data-testid="phone-distribution-map"
						className="absolute inset-0 z-10 flex flex-col bg-background"
					>
						<header className="flex shrink-0 items-center justify-between border-b py-1 pr-1 pl-4">
							<h2 className="font-heading text-base font-semibold">
								{t('workspace.routing.distribution.preview')}
							</h2>
							<button
								type="button"
								aria-label={t('workspace.routing.phone.closeMap')}
								className="flex size-11 items-center justify-center rounded-md"
								onClick={() => setMapOpen(false)}
							>
								<X className="size-5" aria-hidden="true" />
							</button>
						</header>
						<div className="relative min-h-0 flex-1">
							<DistributionPreviewMap
								cards={view.cards}
								unassigned={view.unassigned}
								starts={flow.starts}
								colors={flow.colors}
								currentLines={flow.currentLines}
							/>
						</div>
					</section>
				)}
			</DialogContent>

			<AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t('workspace.routing.phone.discardTitle')}</AlertDialogTitle>
						<AlertDialogDescription>
							{t('workspace.routing.phone.discardDescription')}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t('workspace.routing.phone.keep')}</AlertDialogCancel>
						<AlertDialogAction onClick={onClose}>
							{t('workspace.routing.phone.discard')}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Dialog>
	)
}

function PhoneDistributionFooter({
	flow,
	step,
	onBack,
	onNext,
}: {
	flow: DistributionFlow
	step: Step
	onBack: () => void
	onNext: () => void
}) {
	const { t } = useTranslation()
	const { status } = flow
	const notice = status.applyFailed || status.loadFailed || status.proposeFailed || status.computing
	const chosen =
		step === 1
			? t('workspace.routing.distribution.moyenCount', { count: flow.assetIds.length })
			: step === 2
				? t('workspace.routing.distribution.poiCount', { count: flow.poiIds.length })
				: t('workspace.routing.distribution.changeCount', { count: flow.view?.changeCount ?? 0 })
	const big = 'h-11 px-4 text-base'
	const next =
		step === 1 ? (
			<Button className={big} disabled={flow.assetIds.length === 0} onClick={onNext}>
				{t('workspace.routing.phone.next')}
			</Button>
		) : step === 2 ? (
			<Button className={big} disabled={!flow.canPropose} onClick={flow.propose}>
				{t('workspace.routing.phone.propose')}
			</Button>
		) : status.stale ? (
			<Button className={big} onClick={flow.recompute}>
				{t('workspace.routing.distribution.recompute')}
			</Button>
		) : (
			<Button className={big} disabled={!flow.canApply} onClick={flow.confirm}>
				{t('workspace.routing.distribution.apply')}
			</Button>
		)

	return (
		<footer className="flex shrink-0 flex-col gap-2 border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
			{notice && <FooterStatus step={step === 3 ? 2 : 1} {...status} />}
			<div className="flex items-center gap-3">
				{step > 1 ? (
					<Button variant="outline" className={big} disabled={flow.applying} onClick={onBack}>
						{t('workspace.routing.phone.back')}
					</Button>
				) : null}
				<output aria-live="polite" className="min-w-0 flex-1 truncate text-muted-foreground">
					{chosen}
				</output>
				{next}
			</div>
		</footer>
	)
}
