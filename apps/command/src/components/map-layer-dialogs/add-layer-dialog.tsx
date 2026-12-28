// The large « Ajouter un calque » window (design 1514, screen 4),
// shared by both Calque de référence tiers (Paramètres d'Organisation ›
// Calques, Paramètres de l'Opération › Calques) and by the Calques tab. What a
// user sees depends on what they may add: tiles and the custom tile address
// for an Admin, the sources the server reads for an Admin or an Éditeur of an
// Operation (§9).

import { createMapLayerInputSchema } from '@faufil/domain'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeft, Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import type { SuggestionPerimeter } from '@/lib/layer-catalog/search'
import { useTRPC } from '@/lib/trpc'

import {
	type CatalogImportPick,
	CatalogPane,
	type CatalogPaneProps,
	type CreateTiles,
	DEFAULT_OPACITY,
} from './catalog-pane'
import { type MapLayerFieldValues, MapLayerFields, asMapLayerFieldValuesForm } from './shared'

export type { CatalogImportPick } from './catalog-pane'

export type AddMapLayerTier =
	| { kind: 'operation'; operationId: string }
	| { kind: 'organization'; organizationId: string }

const PREFIX = 'mapLayers.catalog'

// Same fields on both tiers' create inputs, minus the scope key the tier adds.
const customLayerSchema = createMapLayerInputSchema.omit({ operationId: true, layerId: true })

// The tier's own list (to mark already-present sources) and create mutation. Both
// query/mutation hooks are called unconditionally; only the matching one is used.
function useTierLayers(tier: AddMapLayerTier) {
	const trpc = useTRPC()
	const operationId = tier.kind === 'operation' ? tier.operationId : ''
	const organizationId = tier.kind === 'organization' ? tier.organizationId : ''

	const operationList = useQuery({
		...trpc.mapLayer.list.queryOptions({ operationId }),
		enabled: tier.kind === 'operation',
	})
	const templateList = useQuery({
		...trpc.mapLayerTemplate.list.queryOptions({ organizationId }),
		enabled: tier.kind === 'organization',
	})
	const invalidateOperation = useInvalidateOnSuccess(trpc.mapLayer.list.queryKey({ operationId }))
	const invalidateTree = useInvalidateOnSuccess(trpc.layer.tree.queryKey({ operationId }))
	const invalidateTemplate = useInvalidateOnSuccess(
		trpc.mapLayerTemplate.list.queryKey({ organizationId }),
	)
	const createOperationLayer = useMutation(
		trpc.mapLayer.create.mutationOptions({
			onSuccess: () => {
				invalidateOperation()
				invalidateTree()
			},
		}),
	)
	const createTemplate = useMutation(
		trpc.mapLayerTemplate.create.mutationOptions({ onSuccess: invalidateTemplate }),
	)

	const existing = tier.kind === 'operation' ? operationList.data : templateList.data
	const create: CreateTiles = (values, parentLayerId) =>
		tier.kind === 'operation'
			? createOperationLayer.mutateAsync({
					operationId: tier.operationId,
					layerId: parentLayerId,
					...values,
				})
			: createTemplate.mutateAsync({ organizationId: tier.organizationId, ...values })
	return {
		existingUrlTemplates: new Set((existing ?? []).map((layer) => layer.urlTemplate)),
		create,
	}
}

function CustomSourceForm({
	create,
	onBack,
}: {
	create: (values: MapLayerFieldValues) => Promise<unknown>
	onBack: () => void
}) {
	const { t } = useTranslation()
	const {
		register,
		watch,
		setValue,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<MapLayerFieldValues>({
		resolver: zodResolver(customLayerSchema),
		defaultValues: { defaultOpacity: DEFAULT_OPACITY },
	})
	const [failed, setFailed] = useState(false)

	const onSubmit = handleSubmit(async (values) => {
		setFailed(false)
		try {
			await create(values)
			onBack()
		} catch {
			setFailed(true)
		}
	})

	return (
		<form className="flex flex-col gap-4 overflow-y-auto p-6" onSubmit={onSubmit} noValidate>
			<Button type="button" variant="ghost" size="sm" className="self-start" onClick={onBack}>
				<ArrowLeft />
				{t(`${PREFIX}.back`)}
			</Button>
			<MapLayerFields
				idPrefix="add-ml"
				{...asMapLayerFieldValuesForm({ register, errors, watch, setValue })}
			/>
			{failed && (
				<p role="alert" className="text-sm text-destructive">
					{t(`${PREFIX}.addError`)}
				</p>
			)}
			<Button type="submit" disabled={isSubmitting}>
				{t('common.save')}
			</Button>
		</form>
	)
}

export interface AddMapLayerWindowProps extends CatalogPaneProps {
	onOpenChange: (open: boolean) => void
}

// The window itself, free of any data access: the tier wrapper below feeds it.
export function AddMapLayerWindow(props: AddMapLayerWindowProps) {
	const { open, onOpenChange } = props
	const { t } = useTranslation()
	const [custom, setCustom] = useState(false)

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) setCustom(false)
				onOpenChange(next)
			}}
		>
			<DialogContent className="flex h-[85vh] flex-col gap-0 p-0 sm:max-w-6xl">
				<DialogDescription className="sr-only">{t(`${PREFIX}.description`)}</DialogDescription>
				{custom && props.create ? (
					<>
						<DialogTitle className="px-6 pt-6">{t(`${PREFIX}.title`)}</DialogTitle>
						<CustomSourceForm
							create={(values) => props.create?.(values, null) ?? Promise.resolve()}
							onBack={() => setCustom(false)}
						/>
					</>
				) : (
					<CatalogPane {...props} onCustom={() => setCustom(true)} />
				)}
			</DialogContent>
		</Dialog>
	)
}

export function AddMapLayerDialog({
	open,
	onOpenChange,
	tier,
	perimeter,
	canAddTiles = true,
	onImportSource,
	onImportFile,
	parentLayers,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	tier: AddMapLayerTier
	perimeter?: SuggestionPerimeter | null
	canAddTiles?: boolean
	onImportSource?: (pick: CatalogImportPick) => void
	onImportFile?: (parentLayerId: string | null) => void
	parentLayers?: Array<{ id: string; name: string }>
}) {
	const { existingUrlTemplates, create } = useTierLayers(tier)
	return (
		<AddMapLayerWindow
			open={open}
			onOpenChange={onOpenChange}
			perimeter={perimeter}
			existingUrlTemplates={existingUrlTemplates}
			create={canAddTiles ? create : undefined}
			allowCustom={canAddTiles}
			onImportSource={onImportSource}
			onImportFile={onImportFile}
			parentLayers={parentLayers}
		/>
	)
}

// The « Ajouter » entry point of both Paramètres screens: a button and its window.
export function AddMapLayerButton({
	tier,
	perimeter,
	disabled,
}: {
	tier: AddMapLayerTier
	perimeter?: SuggestionPerimeter | null
	disabled: boolean
}) {
	const { t } = useTranslation()
	const [open, setOpen] = useState(false)
	return (
		<>
			<Button size="sm" disabled={disabled} onClick={() => setOpen(true)}>
				<Plus />
				{t('mapLayers.create')}
			</Button>
			<AddMapLayerDialog open={open} onOpenChange={setOpen} tier={tier} perimeter={perimeter} />
		</>
	)
}
