import type { LayerImportUrlSource } from '@faufil/domain'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { lotProvenance } from '@/lib/import-lot-source'
import type { SuggestionPerimeter } from '@/lib/layer-catalog/search'
import {
	LayerImportApiError,
	type LayerImportStage,
	commitImport,
	summarizeFile,
	summarizeUrl,
} from '@/lib/layer-import-api'
import { baseName, droppedFileKind, planImport } from '@/lib/layer-import-plan'
import { LAYER_PALETTE } from '@/lib/layer-tree/palette'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import { ImportWizardDialog, type LotSource } from '../../import-wizard-dialog'
import { useLayerMutations } from '../use-layer-mutations'
import {
	type ImportDestination,
	ImportDestinationStep,
	type ObjectsTarget,
} from './import-destination-step'
import { ImportErrorPane } from './import-errors'
import { ImportSourceStep } from './import-source-step'
import { ImportSummaryStep } from './import-summary-step'
import { type ImportPreset, useImportPreset } from './use-import-preset'

type Wizard =
	| { step: 'source' }
	| { step: 'summary' | 'destination'; stage: LayerImportStage }
	| { step: 'error'; error: LayerImportApiError }

interface Origin {
	// The file dropped, or the address read: kept to hand over, retry and name things.
	file: File | null
	address: LayerImportUrlSource | null
}

const STEPS = ['source', 'summary', 'destination'] as const

function asImportError(error: unknown): LayerImportApiError {
	return error instanceof LayerImportApiError ? error : new LayerImportApiError('unknown')
}

function defaultTargetName(origin: Origin, stage: LayerImportStage): string {
	if (origin.file) return baseName(origin.file.name)
	return origin.address?.typeName ?? stage.layerNames[0] ?? ''
}

function stageOf(wizard: Wizard): LayerImportStage | null {
	return wizard.step === 'summary' || wizard.step === 'destination' ? wizard.stage : null
}

function stepIndexOf(step: Wizard['step']): number {
	const index = STEPS.indexOf(step as (typeof STEPS)[number])
	return index < 0 ? 0 : index
}

type PrimaryAction = { kind: 'continue' | 'handoff' | 'import'; disabled: boolean; label: string }

function importLabelKey(linked: boolean, invalidCount: number): string {
	const prefix = 'workspace.layersPanel.importWizard'
	if (linked) return `${prefix}.importLinked`
	return invalidCount > 0 ? `${prefix}.importValid` : `${prefix}.importObjects`
}

function primaryAction(input: {
	step: Wizard['step']
	linked: boolean
	toPoiZones: boolean
	disabled: boolean
	label: string
}): PrimaryAction {
	if (input.step === 'summary') return { kind: 'continue', disabled: false, label: input.label }
	if (input.toPoiZones && !input.linked) {
		return { kind: 'handoff', disabled: false, label: input.label }
	}
	return { kind: 'import', disabled: input.disabled, label: input.label }
}

function WizardFooter({
	busy,
	primary,
	count,
	onBack,
	onContinue,
	onHandoff,
	onImport,
}: {
	busy: boolean
	primary: PrimaryAction
	count: number
	onBack: () => void
	onContinue: () => void
	onHandoff: () => void
	onImport: () => void
}) {
	const { t } = useTranslation()
	const onClick = { continue: onContinue, handoff: onHandoff, import: onImport }[primary.kind]
	return (
		<div className="flex justify-between gap-2 border-t pt-4">
			<Button type="button" variant="outline" disabled={busy} onClick={onBack}>
				{t('workspace.layersPanel.importWizard.back')}
			</Button>
			<Button type="button" disabled={primary.disabled} onClick={onClick}>
				{primary.kind === 'import' ? t(primary.label, { count }) : t('common.continue')}
			</Button>
		</div>
	)
}

function StepsList({ stepIndex }: { stepIndex: number }) {
	const { t } = useTranslation()
	const prefix = 'workspace.layersPanel.importWizard'
	return (
		<ol className="flex items-center gap-3 text-sm" aria-label={t(`${prefix}.stepsLabel`)}>
			{STEPS.map((key, index) => (
				<li
					key={key}
					aria-current={index === stepIndex ? 'step' : undefined}
					className={cn(
						'flex items-center gap-2',
						index === stepIndex ? 'font-medium' : 'text-muted-foreground',
					)}
				>
					<span
						className={cn(
							'flex size-6 items-center justify-center rounded-full text-xs',
							index <= stepIndex ? 'bg-primary text-primary-foreground' : 'bg-muted',
						)}
					>
						{index + 1}
					</span>
					{t(`${prefix}.steps.${key}`)}
				</li>
			))}
		</ol>
	)
}

// The single import wizard of the Calques tab. One door
// for every source; the destination decides: Objets in a Calque (default, or a
// Calque lié over 2 000 objects), or a POI and Zones lot, which goes on in the
// existing lot wizard unchanged.
export function LayerImportWizard({
	open,
	onOpenChange,
	operationId,
	perimeter,
	poiTypes,
	zoneTypes,
	preset,
	onImage,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	operationId: string
	perimeter: SuggestionPerimeter | null | undefined
	poiTypes: { id: string; name: string }[]
	zoneTypes: { id: string; name: string }[]
	preset?: ImportPreset | null
	onImage: (file: File) => void // A PNG or JPG is placed by hand on the map.
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { update } = useLayerMutations(operationId)
	const fileInputRef = useRef<HTMLInputElement>(null)
	const { data: tree } = useQuery({
		...trpc.layer.tree.queryOptions({ operationId }),
		enabled: open,
	})

	const [wizard, setWizard] = useState<Wizard>({ step: 'source' })
	const [origin, setOrigin] = useState<Origin>({ file: null, address: null })
	const [busy, setBusy] = useState(false)
	const [perimeterOnly, setPerimeterOnly] = useState(false)
	const [destination, setDestination] = useState<ImportDestination>('layer')
	const [target, setTarget] = useState<ObjectsTarget>({
		name: '',
		parentLayerId: null,
		color: LAYER_PALETTE[2].value,
	})
	const [handoff, setHandoff] = useState<LotSource | null>(null)

	// Bumped on close: an answer that arrives afterwards belongs to nobody.
	const session = useRef(0)

	const presetHandling = useImportPreset(open, preset, ({ parentLayerId, source }) => {
		setTarget((current) => ({ ...current, parentLayerId }))
		if (source) void read({ file: null, address: source }, () => summarizeUrl(operationId, source))
	})

	function reset() {
		session.current += 1
		presetHandling.forget()
		setWizard({ step: 'source' })
		setOrigin({ file: null, address: null })
		setBusy(false)
		setPerimeterOnly(false)
		setDestination('layer')
		setTarget({ name: '', parentLayerId: null, color: LAYER_PALETTE[2].value })
		setHandoff(null)
	}

	function close() {
		reset()
		onOpenChange(false)
	}

	async function read(next: Origin, task: () => Promise<LayerImportStage>) {
		const started = session.current
		setBusy(true)
		setOrigin(next)
		try {
			const stage = await task()
			if (started !== session.current) return
			setTarget((current) => ({
				...current,
				name: presetHandling.nameFor(next.address) ?? defaultTargetName(next, stage),
			}))
			setPerimeterOnly(false)
			setDestination('layer')
			setWizard({ step: 'summary', stage })
		} catch (error) {
			if (started !== session.current) return
			setWizard({ step: 'error', error: asImportError(error) })
		} finally {
			if (started === session.current) setBusy(false)
		}
	}

	function handleFile(file: File) {
		const kind = droppedFileKind(file.name)
		if (kind === 'image') {
			close()
			return onImage(file)
		}
		if (kind === 'unsupported') {
			setOrigin({ file, address: null })
			setWizard({ step: 'error', error: new LayerImportApiError('unsupported-format') })
			return
		}
		void read({ file, address: null }, () => summarizeFile(operationId, file))
	}

	function handleAddress(source: LayerImportUrlSource) {
		void read({ file: null, address: source }, () => summarizeUrl(operationId, source))
	}

	async function runImport(stage: LayerImportStage) {
		const started = session.current
		setBusy(true)
		try {
			const result = await commitImport({
				operationId,
				stageId: stage.stageId,
				perimeterOnly,
				name: target.name.trim() || t('workspace.layersPanel.newLayerName'),
				parentLayerId: target.parentLayerId,
			})
			update.mutate({ id: result.layerId, color: target.color })
			await queryClient.invalidateQueries({ queryKey: trpc.layer.tree.queryKey({ operationId }) })
			await queryClient.invalidateQueries({
				queryKey: trpc.layerLink.list.queryKey({ operationId }),
			})
			// The import did happen, so the caches above are refreshed either way.
			if (started !== session.current) return
			toast.success(
				result.kind === 'linked'
					? t('workspace.layersPanel.importWizard.doneLinked')
					: t('workspace.layersPanel.importWizard.doneObjects', { count: result.created }),
			)
			close()
		} catch (error) {
			if (started !== session.current) return
			setWizard({ step: 'error', error: asImportError(error) })
		} finally {
			if (started === session.current) setBusy(false)
		}
	}

	const sourceName = origin.file?.name ?? origin.address?.url ?? ''
	const stage = stageOf(wizard)
	const plan = stage ? planImport(stage, { perimeterOnly }) : null
	const stepIndex = stepIndexOf(wizard.step)
	const prefix = 'workspace.layersPanel.importWizard'

	// POI and Zones: the lot wizard takes over with the reading the server holds.
	if (handoff) {
		return (
			<ImportWizardDialog
				open={open}
				onOpenChange={(next) => !next && close()}
				{...{ operationId, poiTypes, zoneTypes }}
				source={handoff}
				onBack={() => setHandoff(null)}
				onError={(error) => {
					setHandoff(null)
					setWizard({ step: 'error', error })
				}}
			/>
		)
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) close()
			}}
		>
			<DialogContent className="sm:max-w-2xl" data-testid="layer-import-wizard">
				<DialogHeader>
					<DialogTitle>{t(`${prefix}.title`)}</DialogTitle>
				</DialogHeader>

				<StepsList stepIndex={stepIndex} />

				{wizard.step === 'source' && (
					<ImportSourceStep
						operationId={operationId}
						fileInputRef={fileInputRef}
						initialAddress={origin.address}
						busy={busy}
						onFile={handleFile}
						onAddress={handleAddress}
					/>
				)}

				{wizard.step === 'error' && (
					<ImportErrorPane
						error={wizard.error}
						fileName={origin.file?.name ?? null}
						address={origin.address?.url ?? null}
						actions={{
							onClose: close,
							onPickFile: () => {
								setWizard({ step: 'source' })
								setTimeout(() => fileInputRef.current?.click(), 0)
							},
							onEditAddress: () => setWizard({ step: 'source' }),
							onRetry: () => {
								if (origin.address) handleAddress(origin.address)
								else if (origin.file) handleFile(origin.file)
							},
						}}
					/>
				)}

				{stage && plan && wizard.step === 'summary' && (
					<ImportSummaryStep
						stage={stage}
						plan={plan}
						perimeterOnly={perimeterOnly}
						perimeter={perimeter}
						{...{ sourceName, name: target.name }}
						onPerimeterOnlyChange={setPerimeterOnly}
					/>
				)}

				{stage && plan && wizard.step === 'destination' && (
					<ImportDestinationStep
						count={plan.objectCount}
						linked={plan.linked}
						poiZonesRefusal={plan.poiZonesRefusal}
						destination={plan.poiZonesRefusal ? 'layer' : destination}
						onDestinationChange={setDestination}
						target={target}
						onTargetChange={setTarget}
						layers={tree?.layers ?? []}
					/>
				)}

				{stage && plan && (
					<WizardFooter
						busy={busy}
						onBack={() =>
							setWizard(
								wizard.step === 'destination' ? { step: 'summary', stage } : { step: 'source' },
							)
						}
						primary={primaryAction({
							step: wizard.step,
							linked: plan.linked,
							toPoiZones: destination === 'poi-zones' && plan.poiZonesRefusal === null,
							disabled: busy || target.name.trim() === '',
							label: importLabelKey(plan.linked, stage.invalidCount),
						})}
						onContinue={() => setWizard({ step: 'destination', stage })}
						onHandoff={() =>
							setHandoff({
								stageId: stage.stageId,
								perimeterOnly,
								lotName: target.name.trim(),
								...lotProvenance(origin.file, origin.address?.url ?? null),
							})
						}
						onImport={() => void runImport(stage)}
						count={plan.objectCount}
					/>
				)}
			</DialogContent>
		</Dialog>
	)
}
