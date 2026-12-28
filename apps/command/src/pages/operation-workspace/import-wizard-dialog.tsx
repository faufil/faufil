// The import wizard (design 3b-3g): drop a file, preview
// what it contains, name the lot and map POI Types, import. Parsing is
// entirely client-side (import-file.ts + packages/domain's
// splitFeaturesByGeometry) — the server only ever receives already-resolved
// POI/Zone candidates (see `importBatch.create`).

import {
	IMPORT_BATCH_MAX_FEATURES,
	type ParsedPointFeature,
	type ParsedPolygonFeature,
	countAttributeValues,
	listCandidateAttributeKeys,
	splitFeaturesByGeometry,
} from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { UploadCloud } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { ImportFileParseError, parseImportFile } from '@/lib/import-file'
import { useTRPC } from '@/lib/trpc'

interface PoiTypeOption {
	id: string
	name: string
}
interface ZoneTypeOption {
	id: string
	name: string
}

type WizardStep =
	| { kind: 'drop' }
	| { kind: 'file-error'; message: string }
	| { kind: 'too-large'; sourceFilename: string; totalCount: number }
	| {
			kind: 'preview' | 'configure'
			sourceFilename: string
			format: 'geojson' | 'kml'
			points: ParsedPointFeature[]
			polygons: ParsedPolygonFeature[]
			unsupportedCount: number
	  }

function baseNameWithoutExtension(filename: string): string {
	return filename.replace(/\.(geojson|json|kml)$/i, '')
}

export function ImportWizardDialog({
	open,
	onOpenChange,
	operationId,
	poiTypes,
	zoneTypes,
	initialFile,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	operationId: string
	poiTypes: PoiTypeOption[]
	zoneTypes: ZoneTypeOption[]
	// A file already dropped in the single import wizard.
	initialFile?: File | null
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.importBatch.list.queryKey({ operationId }))
	const fileInputRef = useRef<HTMLInputElement>(null)

	const [step, setStep] = useState<WizardStep>({ kind: 'drop' })
	const [lotName, setLotName] = useState('')
	const [attributeKey, setAttributeKey] = useState<string | null>(null)
	const [typeByValue, setTypeByValue] = useState<Record<string, string>>({})
	const [zoneTypeId, setZoneTypeId] = useState<string>(zoneTypes[0]?.id ?? '')

	const createBatch = useMutation(
		trpc.importBatch.create.mutationOptions({
			onSuccess: (batch) => {
				invalidate()
				toast.success(t('workspace.imports.wizard.successToast', { name: batch.name }))
				reset()
				onOpenChange(false)
			},
			onError: () => {
				toast.error(t('workspace.imports.wizard.submitError'))
			},
		}),
	)

	function reset() {
		setStep({ kind: 'drop' })
		setLotName('')
		setAttributeKey(null)
		setTypeByValue({})
		if (fileInputRef.current) fileInputRef.current.value = ''
	}

	async function handleFile(file: File) {
		try {
			const { format, featureCollection } = await parseImportFile(file)
			const { points, polygons, unsupportedCount } = splitFeaturesByGeometry(featureCollection)
			const totalCount = points.length + polygons.length

			if (totalCount === 0) {
				setStep({
					kind: 'file-error',
					message: t('workspace.imports.wizard.errorNoUsableFeature'),
				})
				return
			}
			if (totalCount > IMPORT_BATCH_MAX_FEATURES) {
				setStep({ kind: 'too-large', sourceFilename: file.name, totalCount })
				return
			}

			setLotName(baseNameWithoutExtension(file.name))
			const candidateKey = listCandidateAttributeKeys(points)[0] ?? null
			setAttributeKey(candidateKey)
			setStep({
				kind: 'preview',
				sourceFilename: file.name,
				format,
				points,
				polygons,
				unsupportedCount,
			})
		} catch (error) {
			const message =
				error instanceof ImportFileParseError
					? error.message
					: t('workspace.imports.wizard.errorGeneric')
			setStep({ kind: 'file-error', message })
		}
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: read the handed-over file once
	useEffect(() => {
		if (initialFile) void handleFile(initialFile)
	}, [initialFile])

	function handleSubmit() {
		if (step.kind !== 'configure') return
		// Design 3d — "une valeur sans correspondance prend le premier Type":
		// the fallback applies both when no attribute was chosen at all, and
		// when a specific value was never assigned its own Type below.
		const fallbackPoiTypeId = poiTypes[0]?.id
		if (!fallbackPoiTypeId) return
		const pois = step.points.map((point) => {
			const rawValue = attributeKey ? point.properties[attributeKey] : undefined
			const value = rawValue === undefined ? undefined : String(rawValue)
			const poiTypeId = (value !== undefined ? typeByValue[value] : undefined) ?? fallbackPoiTypeId
			return { name: point.name, lat: point.lat, lon: point.lon, poiTypeId }
		})

		createBatch.mutate({
			operationId,
			name: lotName.trim() || step.sourceFilename,
			sourceFilename: step.sourceFilename,
			format: step.format,
			pois,
			zoneTypeId: step.polygons.length > 0 ? zoneTypeId : undefined,
			zones: step.polygons.map((polygon) => ({ name: polygon.name, geometry: polygon.geometry })),
		})
	}

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) reset()
				onOpenChange(next)
			}}
		>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t('workspace.imports.wizard.title')}</DialogTitle>
				</DialogHeader>

				{step.kind === 'drop' && (
					<div className="flex flex-col gap-4">
						<button
							type="button"
							onClick={() => fileInputRef.current?.click()}
							onDragOver={(event) => event.preventDefault()}
							onDrop={(event) => {
								event.preventDefault()
								const file = event.dataTransfer.files[0]
								if (file) void handleFile(file)
							}}
							className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed p-10 text-center hover:bg-accent/40"
						>
							<UploadCloud className="size-8 text-muted-foreground" />
							<p className="font-medium">{t('workspace.imports.wizard.dropTitle')}</p>
							<p className="text-sm text-muted-foreground">
								{t('workspace.imports.wizard.dropSubtitle')}
							</p>
						</button>
						<input
							ref={fileInputRef}
							type="file"
							accept=".geojson,.json,.kml"
							className="hidden"
							onChange={(event) => {
								const file = event.target.files?.[0]
								if (file) void handleFile(file)
							}}
						/>
					</div>
				)}

				{step.kind === 'file-error' && (
					<div className="flex flex-col gap-4">
						<p className="text-sm text-destructive">{step.message}</p>
						<Button variant="outline" onClick={() => setStep({ kind: 'drop' })}>
							{t('common.retry')}
						</Button>
					</div>
				)}

				{step.kind === 'too-large' && (
					<div className="flex flex-col gap-4">
						<p className="text-sm text-destructive">
							{t('workspace.imports.wizard.errorTooLarge', {
								count: step.totalCount,
								max: IMPORT_BATCH_MAX_FEATURES,
							})}
						</p>
						<Button variant="outline" onClick={() => setStep({ kind: 'drop' })}>
							{t('common.retry')}
						</Button>
					</div>
				)}

				{step.kind === 'preview' && (
					<div className="flex flex-col gap-4">
						<p className="text-sm text-muted-foreground">
							{t('workspace.imports.wizard.previewHint')}
						</p>
						<div className="grid grid-cols-3 gap-3">
							<div className="rounded-lg bg-muted/60 p-3">
								<div className="text-2xl font-semibold">{step.points.length}</div>
								<p className="text-xs text-muted-foreground">
									{t('workspace.imports.wizard.previewPoints')}
								</p>
							</div>
							<div className="rounded-lg bg-muted/60 p-3">
								<div className="text-2xl font-semibold">{step.polygons.length}</div>
								<p className="text-xs text-muted-foreground">
									{t('workspace.imports.wizard.previewPolygons')}
								</p>
							</div>
							<div className="rounded-lg border border-dashed p-3">
								<div className="text-2xl font-semibold">{step.unsupportedCount}</div>
								<p className="text-xs text-muted-foreground">
									{t('workspace.imports.wizard.previewIgnored')}
								</p>
							</div>
						</div>
						<Button onClick={() => setStep({ ...step, kind: 'configure' })}>
							{t('common.continue')}
						</Button>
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
							<div className="flex flex-col gap-2 rounded-lg border p-3">
								<Label>{t('workspace.imports.wizard.attributeMapping')}</Label>
								<Select
									value={attributeKey ?? ''}
									onChange={(event) => setAttributeKey(event.target.value || null)}
								>
									<option value="">{t('workspace.imports.wizard.attributeNone')}</option>
									{listCandidateAttributeKeys(step.points).map((key) => (
										<option key={key} value={key}>
											{key}
										</option>
									))}
								</Select>
								{attributeKey &&
									countAttributeValues(step.points, attributeKey).map(({ value, count }) => (
										<div key={value} className="flex items-center justify-between gap-2 text-sm">
											<span className="truncate">
												{value} · {t('workspace.imports.wizard.objectCount', { count })}
											</span>
											<Select
												className="w-40"
												value={typeByValue[value] ?? poiTypes[0]?.id ?? ''}
												onChange={(event) =>
													setTypeByValue((current) => ({ ...current, [value]: event.target.value }))
												}
											>
												{poiTypes.map((poiType) => (
													<option key={poiType.id} value={poiType.id}>
														{poiType.name}
													</option>
												))}
											</Select>
										</div>
									))}
								<p className="text-xs text-muted-foreground">
									{attributeKey
										? t('workspace.imports.wizard.attributeMappingHelp')
										: t('workspace.imports.wizard.attributeNoneHelp', {
												type: poiTypes[0]?.name ?? '',
											})}
								</p>
							</div>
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

						<Button
							onClick={handleSubmit}
							disabled={
								createBatch.isPending ||
								(step.polygons.length > 0 && !zoneTypeId) ||
								(step.points.length > 0 && poiTypes.length === 0)
							}
						>
							{t('workspace.imports.wizard.importButton', {
								count: step.points.length + step.polygons.length,
							})}
						</Button>
					</div>
				)}
			</DialogContent>
		</Dialog>
	)
}
