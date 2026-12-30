// The POI and Zones lot wizard (design 3c-3d), reached from the single import
// wizard once the server has read a source (file or address): preview what the
// reading holds, name the lot and map POI Types, import. The objects come from the
// server, already in WGS84 with multi-part geometries split (`stageFeatures`); the
// browser only sorts them into POI and Zone candidates for `importBatch.create`.

import {
	type ImportFormat,
	type ParsedPointFeature,
	type ParsedPolygonFeature,
	listCandidateAttributeKeys,
	splitFeaturesByGeometry,
} from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { LayerImportApiError, stageFeatures } from '@/lib/layer-import-api'
import { useTRPC } from '@/lib/trpc'

import { PoiTypeMapping } from './import-wizard-poi-types'

interface TypeOption {
	id: string
	name: string
}

// The reading the lot is made from, and how it is named.
export interface LotSource {
	stageId: string
	perimeterOnly: boolean
	lotName: string
	// The file name, or the address's host alone (an address can carry a key).
	sourceFilename: string
	format: ImportFormat
}

interface Reading {
	points: ParsedPointFeature[]
	polygons: ParsedPolygonFeature[]
	unsupportedCount: number
}

type WizardStep = { kind: 'loading' } | ({ kind: 'preview' | 'configure' } & Reading)

function PreviewCounts({ reading }: { reading: Reading }) {
	const { t } = useTranslation()
	const counts = [
		[reading.points.length, 'previewPoints'],
		[reading.polygons.length, 'previewPolygons'],
		[reading.unsupportedCount, 'previewIgnored'],
	] as const
	return (
		<div className="grid grid-cols-3 gap-3">
			{counts.map(([count, key], index) => (
				<div
					key={key}
					className={
						index === 2 ? 'rounded-lg border border-dashed p-3' : 'rounded-lg bg-muted/60 p-3'
					}
				>
					<div className="text-2xl font-semibold">{count}</div>
					<p className="text-xs text-muted-foreground">{t(`workspace.imports.wizard.${key}`)}</p>
				</div>
			))}
		</div>
	)
}

export function ImportWizardDialog({
	open,
	onOpenChange,
	operationId,
	poiTypes,
	zoneTypes,
	source,
	onBack,
	onError,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	operationId: string
	poiTypes: TypeOption[]
	zoneTypes: TypeOption[]
	source: LotSource
	// Back to the destination step of the single import wizard, its reading intact.
	onBack: () => void
	// The reading could not be fetched (expired, refused): the single wizard shows why.
	onError: (error: LayerImportApiError) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.importBatch.list.queryKey({ operationId }))

	const [step, setStep] = useState<WizardStep>({ kind: 'loading' })
	const [lotName, setLotName] = useState(source.lotName)
	const [attributeKey, setAttributeKey] = useState<string | null>(null)
	const [typeByValue, setTypeByValue] = useState<Record<string, string>>({})
	const [allPointsTypeId, setAllPointsTypeId] = useState(poiTypes[0]?.id ?? '')
	const [zoneTypeId, setZoneTypeId] = useState<string>(zoneTypes[0]?.id ?? '')

	const createBatch = useMutation(
		trpc.importBatch.create.mutationOptions({
			onSuccess: (batch) => {
				invalidate()
				toast.success(t('workspace.imports.wizard.successToast', { name: batch.name }))
				onOpenChange(false)
			},
			onError: () => {
				toast.error(t('workspace.imports.wizard.submitError'))
			},
		}),
	)

	// biome-ignore lint/correctness/useExhaustiveDependencies: one fetch per reading handed over
	useEffect(() => {
		let current = true
		const { stageId, perimeterOnly } = source
		stageFeatures({ operationId, stageId, perimeterOnly })
			.then((collection) => {
				if (!current) return
				const reading = splitFeaturesByGeometry(collection)
				setAttributeKey(listCandidateAttributeKeys(reading.points)[0] ?? null)
				setStep({ kind: 'preview', ...reading })
			})
			.catch((error: unknown) => {
				if (!current) return
				onError(error instanceof LayerImportApiError ? error : new LayerImportApiError('unknown'))
			})
		return () => {
			current = false
		}
	}, [source.stageId, source.perimeterOnly])

	function poiTypeIdFor(point: ParsedPointFeature): string | undefined {
		if (!attributeKey) return allPointsTypeId || poiTypes[0]?.id
		const raw = point.properties[attributeKey]
		const value = raw === undefined ? undefined : String(raw)
		// Design 3d: a value without its own Type takes the first one.
		return (value !== undefined ? typeByValue[value] : undefined) ?? poiTypes[0]?.id
	}

	function handleSubmit() {
		if (step.kind !== 'configure') return
		const pois = step.points.flatMap((point) => {
			const poiTypeId = poiTypeIdFor(point)
			return poiTypeId ? [{ name: point.name, lat: point.lat, lon: point.lon, poiTypeId }] : []
		})
		createBatch.mutate({
			operationId,
			name: lotName.trim() || source.sourceFilename,
			sourceFilename: source.sourceFilename,
			format: source.format,
			pois,
			zoneTypeId: step.polygons.length > 0 ? zoneTypeId : undefined,
			zones: step.polygons.map((polygon) => ({ name: polygon.name, geometry: polygon.geometry })),
		})
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg" data-testid="import-lot-wizard">
				<DialogHeader>
					<DialogTitle>{t('workspace.imports.wizard.title')}</DialogTitle>
				</DialogHeader>

				{step.kind === 'loading' && (
					<Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
				)}

				{step.kind === 'preview' && (
					<div className="flex flex-col gap-4">
						<p className="text-sm text-muted-foreground">
							{t('workspace.imports.wizard.previewHint')}
						</p>
						<PreviewCounts reading={step} />
					</div>
				)}

				{step.kind === 'configure' && (
					<div className="flex flex-col gap-4">
						<FormField
							id="wizard-lot-name"
							label={t('workspace.imports.lotName')}
							description={t('workspace.imports.wizard.lotNameHelp')}
						>
							<Input
								id="wizard-lot-name"
								value={lotName}
								onChange={(event) => setLotName(event.target.value)}
							/>
						</FormField>

						{step.points.length > 0 && (
							<PoiTypeMapping
								points={step.points}
								poiTypes={poiTypes}
								attributeKey={attributeKey}
								onAttributeKeyChange={setAttributeKey}
								typeByValue={typeByValue}
								onTypeByValueChange={setTypeByValue}
								allPointsTypeId={allPointsTypeId || (poiTypes[0]?.id ?? '')}
								onAllPointsTypeIdChange={setAllPointsTypeId}
							/>
						)}

						{step.polygons.length > 0 && (
							<FormField id="wizard-zone-type" label={t('workspace.imports.wizard.zoneType')}>
								<Select
									id="wizard-zone-type"
									value={zoneTypeId}
									onChange={(event) => setZoneTypeId(event.target.value)}
								>
									{zoneTypes.map((zoneType) => (
										<option key={zoneType.id} value={zoneType.id}>
											{zoneType.name}
										</option>
									))}
								</Select>
							</FormField>
						)}
					</div>
				)}

				<div className="flex justify-between gap-2 border-t pt-4">
					<Button
						type="button"
						variant="outline"
						disabled={createBatch.isPending}
						onClick={
							step.kind === 'configure' ? () => setStep({ ...step, kind: 'preview' }) : onBack
						}
					>
						{t('workspace.layersPanel.importWizard.back')}
					</Button>
					{step.kind === 'preview' && (
						<Button type="button" onClick={() => setStep({ ...step, kind: 'configure' })}>
							{t('common.continue')}
						</Button>
					)}
					{step.kind === 'configure' && (
						<Button
							type="button"
							onClick={handleSubmit}
							disabled={
								createBatch.isPending ||
								(step.polygons.length > 0 && !zoneTypeId) ||
								(step.points.length > 0 && poiTypes.length === 0) ||
								step.points.length + step.polygons.length === 0
							}
						>
							{t('workspace.imports.wizard.importButton', {
								count: step.points.length + step.polygons.length,
							})}
						</Button>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}
