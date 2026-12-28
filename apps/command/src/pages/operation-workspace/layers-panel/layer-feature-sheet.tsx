import { type LayerFeatureGeometry, resolveObjectStyle } from '@faufil/domain'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, MapPin, Pencil, Pentagon, Spline, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { layerPathLabel } from '@/lib/layer-tree/draw-destination'
import { polygonAreaHectares } from '@/lib/layer-tree/draw-geometry'
import {
	type AttributeRow,
	type DraftField,
	type FeatureDraft,
	changedFields,
	conflictingFields,
	propertiesToRows,
	rowsToProperties,
	sameField,
} from '@/lib/layer-tree/feature-draft'
import type { WireLayerFeature, WireLayerTree } from '@/lib/layer-tree/types'
import { useTRPC } from '@/lib/trpc'

import type { useLayerWorkspace } from '../use-layer-workspace'
import { ConvertFeatureDialog } from './convert-feature-dialog'
import { AttributesEditor, type FeatureStyleValues, StyleEditor } from './feature-sheet-fields'
import { TheirVersionDialog } from './their-version-dialog'
import type { LayerMutations } from './use-layer-mutations'

interface TypeOption {
	id: string
	name: string
}

interface LayerFeatureSheetProps {
	operationId: string
	feature: WireLayerFeature
	tree: WireLayerTree
	canEdit: boolean
	mutations: LayerMutations
	// operationMember.list rows, to name the author.
	members: { userId: string; userName: string }[] | undefined
	poiTypes: TypeOption[]
	zoneTypes: TypeOption[]
	layerWorkspace: ReturnType<typeof useLayerWorkspace>
	onLocate: (kind: 'poi' | 'zone', id: string) => void
}

const FIELDS: DraftField[] = ['name', 'description', 'properties']

const GEOMETRY_FACTS = {
	Point: { kind: 'point', convertTarget: 'poi', Icon: MapPin },
	LineString: { kind: 'line', convertTarget: null, Icon: Spline },
	Polygon: { kind: 'polygon', convertTarget: 'zone', Icon: Pentagon },
} as const

function areaOf(geometry: LayerFeatureGeometry): number | null {
	const ring = geometry.type === 'Polygon' ? geometry.coordinates[0] : undefined
	return ring ? polygonAreaHectares(ring) : null
}

function serverDraftOf(feature: WireLayerFeature): FeatureDraft {
	return {
		name: feature.name,
		description: feature.description,
		properties: feature.properties,
	}
}

// Maquette 3 — the sheet of one Objet de calque. Fields are saved when the user
// leaves them: the last save wins, and whoever overwrote a value someone else
// saved meanwhile is told (maquette 13) and can look at, or put back, theirs.
export function LayerFeatureSheet({
	operationId,
	feature,
	tree,
	canEdit,
	mutations,
	members,
	poiTypes,
	zoneTypes,
	layerWorkspace,
	onLocate,
}: LayerFeatureSheetProps) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { selectLayerItem, setEditingShapeId, editingShapeId } = layerWorkspace

	const serverDraft = useMemo(() => serverDraftOf(feature), [feature])
	const [name, setName] = useState(feature.name)
	const [description, setDescription] = useState(feature.description)
	const [rows, setRows] = useState<AttributeRow[]>(() => propertiesToRows(feature.properties))
	// What the sheet last agreed on with the server: a field whose draft differs
	// from it is « dirty », and a server value that differs from it was changed by
	// someone else.
	const base = useRef<FeatureDraft>(serverDraft)
	const draft = useRef<FeatureDraft>(serverDraft)
	draft.current = { name, description, properties: rowsToProperties(rows) }

	const [theirVersion, setTheirVersion] = useState<Partial<FeatureDraft> | null>(null)
	const [convertOpen, setConvertOpen] = useState(false)
	const [deleteOpen, setDeleteOpen] = useState(false)

	// A change saved elsewhere reaches the fields the user has not touched.
	useEffect(() => {
		for (const field of FIELDS) {
			if (!sameField(field, draft.current[field], base.current[field])) continue
			if (sameField(field, base.current[field], serverDraft[field])) continue
			base.current = { ...base.current, [field]: serverDraft[field] }
			if (field === 'name') setName(serverDraft.name)
			else if (field === 'description') setDescription(serverDraft.description)
			else setRows(propertiesToRows(serverDraft.properties))
		}
	}, [serverDraft])

	const geometry = feature.geometry
	const layer = tree.layers.find((candidate) => candidate.id === feature.layerId)
	const layerName = layer?.name ?? ''
	const resolved = resolveObjectStyle(tree.layers, feature)
	const author = members?.find((member) => member.userId === feature.createdByUserId)?.userName
	const when = new Date(feature.createdAt).toLocaleString(i18n.language, {
		dateStyle: 'medium',
		timeStyle: 'short',
	})
	const { kind, convertTarget, Icon } = GEOMETRY_FACTS[geometry.type]
	const area = areaOf(geometry)

	function sendFields(values: Partial<FeatureDraft>, fields: DraftField[]) {
		const theirs = conflictingFields(fields, base.current, serverDraft)
		mutations.updateFeature.mutate(
			{ id: feature.id, ...values },
			{
				onSuccess: () => {
					base.current = { ...base.current, ...values }
					if (theirs.length === 0) return
					const snapshot: Partial<FeatureDraft> = {}
					for (const field of theirs) Object.assign(snapshot, { [field]: serverDraft[field] })
					toast(t('workspace.layerFeature.conflict.title'), {
						description: t('workspace.layerFeature.conflict.body', {
							name: feature.name || t(`workspace.layerDraw.defaultName.${geometry.type}`),
						}),
						action: {
							label: t('workspace.layerFeature.conflict.view'),
							onClick: () => setTheirVersion(snapshot),
						},
						duration: 15000,
					})
				},
			},
		)
	}

	// Sends the fields that differ from what the sheet last agreed on.
	function commit(next: FeatureDraft = draft.current) {
		const fields = changedFields(next, base.current)
		if (fields.length === 0) return
		const values: Partial<FeatureDraft> = {}
		for (const field of fields) Object.assign(values, { [field]: next[field] })
		sendFields(values, fields)
	}

	function commitStyle(values: Partial<FeatureStyleValues>) {
		mutations.updateFeature.mutate({ id: feature.id, ...values })
	}

	function restoreTheirs(values: Partial<FeatureDraft>) {
		mutations.updateFeature.mutate({ id: feature.id, ...values })
		base.current = { ...base.current, ...values }
		if (values.name !== undefined) setName(values.name)
		if (values.description !== undefined) setDescription(values.description)
		if (values.properties !== undefined) setRows(propertiesToRows(values.properties))
		setTheirVersion(null)
	}

	return (
		<div className="flex h-full flex-col" data-testid="layer-feature-sheet">
			<div className="flex flex-col gap-1 border-b px-4 py-3">
				<button
					type="button"
					onClick={() => selectLayerItem(null)}
					className="flex w-fit items-center gap-1 text-xs text-primary hover:underline"
				>
					<ArrowLeft className="size-3.5" />
					{t('workspace.layerFeature.back')}
				</button>
				<h2 className="flex items-center gap-2 text-sm font-semibold">
					<Icon className="size-4 shrink-0" style={{ color: resolved.color }} />
					{name || t(`workspace.layerDraw.defaultName.${geometry.type}`)}
				</h2>
				<p className="text-xs text-muted-foreground">
					{t(`workspace.layerFeature.kind.${kind}`)}
					{area !== null &&
						` · ${t('workspace.layerFeature.area', {
							value: area.toLocaleString(i18n.language, { maximumFractionDigits: 1 }),
						})}`}
					{' · '}
					{t('workspace.layerFeature.inLayer', { path: layerPathLabel(tree, feature.layerId) })}
				</p>
			</div>

			<div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
				{canEdit && (
					<Button
						type="button"
						variant="outline"
						size="sm"
						className="w-fit"
						aria-pressed={editingShapeId === feature.id}
						onClick={() => setEditingShapeId(editingShapeId === feature.id ? null : feature.id)}
					>
						<Pencil className="size-4" />
						{t('workspace.layerFeature.editShape')}
					</Button>
				)}

				<div className="flex flex-col gap-1.5">
					<Label htmlFor="layer-feature-name">{t('workspace.layerFeature.name')}</Label>
					<Input
						id="layer-feature-name"
						value={name}
						readOnly={!canEdit}
						maxLength={120}
						onChange={(event) => setName(event.target.value)}
						onBlur={() => commit()}
					/>
				</div>

				<div className="flex flex-col gap-1.5">
					<Label htmlFor="layer-feature-description">
						{t('workspace.layerFeature.description')}
					</Label>
					<Textarea
						id="layer-feature-description"
						value={description}
						readOnly={!canEdit}
						rows={3}
						onChange={(event) => setDescription(event.target.value)}
						onBlur={() => commit()}
					/>
				</div>

				<StyleEditor
					layerName={layerName}
					shown={resolved}
					custom={{
						color: feature.color,
						strokeWidth: feature.strokeWidth,
						fillOpacity: feature.fillOpacity,
					}}
					geometryType={geometry.type}
					readOnly={!canEdit}
					onChange={(values) => commitStyle(values)}
				/>

				<AttributesEditor
					rows={rows}
					readOnly={!canEdit}
					onChange={setRows}
					onCommit={(next) => commit({ ...draft.current, properties: rowsToProperties(next) })}
				/>

				<p className="text-xs text-muted-foreground">
					{author
						? t('workspace.layerFeature.drawnBy', { name: author, date: when })
						: t('workspace.layerFeature.drawnAt', { date: when })}
				</p>
			</div>

			{canEdit && (
				<div className="flex items-center justify-between gap-2 border-t px-4 py-3">
					<Button
						type="button"
						variant="ghost"
						className="text-destructive hover:text-destructive"
						onClick={() => setDeleteOpen(true)}
					>
						<Trash2 className="size-4" />
						{t('workspace.layerFeature.delete')}
					</Button>
					{convertTarget && (
						<Button type="button" variant="outline" onClick={() => setConvertOpen(true)}>
							<MapPin className="size-4" />
							{t(`workspace.layerFeature.convertTo.${convertTarget}`)}
						</Button>
					)}
				</div>
			)}

			{convertTarget && (
				<ConvertFeatureDialog
					operationId={operationId}
					open={convertOpen}
					onOpenChange={setConvertOpen}
					featureId={feature.id}
					featureName={name || t(`workspace.layerDraw.defaultName.${geometry.type}`)}
					layerName={layerName}
					target={convertTarget}
					types={convertTarget === 'poi' ? poiTypes : zoneTypes}
					onConverted={(result) => {
						selectLayerItem(null)
						onLocate(result.kind, result.id)
						toast.success(t(`workspace.layerFeature.convert.done.${result.kind}`))
					}}
				/>
			)}

			<AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t('workspace.layersPanel.deleteDialog.title', { name })}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t('workspace.layersPanel.deleteDialog.bodyFeature')}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t('workspace.layersPanel.deleteDialog.cancel')}</AlertDialogCancel>
						<AlertDialogAction
							onClick={() =>
								mutations.deleteFeature.mutate(
									{ id: feature.id },
									{
										onSuccess: () => {
											selectLayerItem(null)
											void queryClient.invalidateQueries({
												queryKey: trpc.layer.tree.queryKey({ operationId }),
											})
										},
									},
								)
							}
						>
							{t('workspace.layersPanel.deleteDialog.confirm')}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			<TheirVersionDialog
				theirVersion={theirVersion}
				onClose={() => setTheirVersion(null)}
				onRestore={restoreTheirs}
			/>
		</div>
	)
}
