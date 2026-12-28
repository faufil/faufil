// Shared field block for the two Calque de référence tiers —
// see ../map-layer-dialogs.tsx (barrel) for the split rationale, mirroring
// type-dialogs/shared.tsx's own Create/Edit split by category.

import { INVALID_MAP_LAYER_URL_TEMPLATE } from '@faufil/domain'
import type { FieldErrors, UseFormRegister, UseFormSetValue, UseFormWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'

import { LegendUrlField } from './legend-url-field'

// The fields both tiers' create/update inputs share, independent of which
// scope id (organizationId/operationId) carries the rest of the schema.
export interface MapLayerFieldValues {
	name: string
	sourceLabel: string
	urlTemplate: string
	attribution: string
	// Optional; empty = no legend.
	legendUrl?: string | null
	defaultOpacity: number
}

// The dialog's own zod `.refine()` message is the sentinel
// INVALID_MAP_LAYER_URL_TEMPLATE (packages/domain), never displayed raw —
// resolved here to the exact remedy copy from design 2e.
function resolveUrlTemplateError(message: string | undefined, t: (key: string) => string) {
	if (!message) return undefined
	return message === INVALID_MAP_LAYER_URL_TEMPLATE ? t('mapLayers.urlTemplateInvalid') : message
}

// Shared field block for both tiers' Create and Edit dialogs. Typed against
// the plain `MapLayerFieldValues` shape rather than generically over each
// tier's full input type (which also carries `organizationId`/`operationId`/
// `id`) — each call site casts its concretely-typed register/errors/watch/
// setValue down to this shape, since react-hook-form's FieldPath machinery
// doesn't resolve cleanly through a `TFieldValues extends X` generic here.
// The cast is sound: every field this block touches exists, identically
// typed, on both tiers' schemas (packages/domain/src/map-layer.ts) — only the
// extra scope key, which this block never reads or writes, differs.
export function MapLayerFields({
	idPrefix,
	register,
	errors,
	watch,
	setValue,
}: {
	idPrefix: string
	register: UseFormRegister<MapLayerFieldValues>
	errors: FieldErrors<MapLayerFieldValues>
	watch: UseFormWatch<MapLayerFieldValues>
	setValue: UseFormSetValue<MapLayerFieldValues>
}) {
	const { t } = useTranslation()
	const urlTemplateError = resolveUrlTemplateError(errors.urlTemplate?.message, t)
	const opacity = watch('defaultOpacity') ?? 100

	return (
		<>
			<FormField id={`${idPrefix}-name`} label={t('mapLayers.name')} error={errors.name?.message}>
				<Input id={`${idPrefix}-name`} {...register('name')} />
			</FormField>
			<FormField
				id={`${idPrefix}-source-label`}
				label={t('mapLayers.sourceLabel')}
				error={errors.sourceLabel?.message}
				description={!errors.sourceLabel && t('mapLayers.sourceLabelHelp')}
			>
				<Input id={`${idPrefix}-source-label`} {...register('sourceLabel')} />
			</FormField>
			<FormField
				id={`${idPrefix}-url-template`}
				label={t('mapLayers.urlTemplate')}
				error={urlTemplateError}
				description={!urlTemplateError && t('mapLayers.urlTemplateHelp')}
			>
				<Input
					id={`${idPrefix}-url-template`}
					className="font-mono text-xs"
					{...register('urlTemplate')}
					aria-invalid={!!urlTemplateError}
				/>
			</FormField>
			<LegendUrlField
				id={`${idPrefix}-legend-url`}
				registration={register('legendUrl')}
				message={errors.legendUrl?.message}
			/>
			<FormField
				id={`${idPrefix}-attribution`}
				label={t('mapLayers.attribution')}
				error={errors.attribution?.message}
				description={!errors.attribution && t('mapLayers.attributionHelp')}
			>
				<Input id={`${idPrefix}-attribution`} {...register('attribution')} />
			</FormField>
			<FormField
				id={`${idPrefix}-default-opacity`}
				label={t('mapLayers.defaultOpacity')}
				description={t('mapLayers.defaultOpacityHelp')}
			>
				<div className="flex items-center gap-3">
					<Slider
						id={`${idPrefix}-default-opacity`}
						min={10}
						max={100}
						step={10}
						value={[opacity]}
						onValueChange={([value]) => setValue('defaultOpacity', value ?? 100)}
					/>
					<span className="w-12 shrink-0 text-right text-sm tabular-nums">{opacity}%</span>
				</div>
			</FormField>
		</>
	)
}

// Cast helper for the tier dialogs — see MapLayerFields' own comment for why
// this is sound. Untyped `form` parameter rather than `T extends
// MapLayerFieldValues`: the Edit dialogs' update schema makes every field
// optional except `id` (packages/domain/src/map-layer.ts), which structurally
// can't satisfy an `extends` bound requiring `name`/etc. as required — but the
// cast itself is unaffected, since the values are always populated by
// `reset(values)` before an Edit form renders. `any` (not `FieldValues`,
// react-hook-form's own unconstrained base type) because a parameter typed
// `UseFormRegister<FieldValues>` rejects every concrete
// `UseFormRegister<Concrete>` call site below on contravariance — `any` is the
// deliberate escape hatch, not an oversight.
export function asMapLayerFieldValuesForm(form: {
	// biome-ignore lint/suspicious/noExplicitAny: intentional — see the comment above
	register: UseFormRegister<any>
	// biome-ignore lint/suspicious/noExplicitAny: intentional — see the comment above
	errors: FieldErrors<any>
	// biome-ignore lint/suspicious/noExplicitAny: intentional — see the comment above
	watch: UseFormWatch<any>
	// biome-ignore lint/suspicious/noExplicitAny: intentional — see the comment above
	setValue: UseFormSetValue<any>
}): {
	register: UseFormRegister<MapLayerFieldValues>
	errors: FieldErrors<MapLayerFieldValues>
	watch: UseFormWatch<MapLayerFieldValues>
	setValue: UseFormSetValue<MapLayerFieldValues>
} {
	return form as unknown as {
		register: UseFormRegister<MapLayerFieldValues>
		errors: FieldErrors<MapLayerFieldValues>
		watch: UseFormWatch<MapLayerFieldValues>
		setValue: UseFormSetValue<MapLayerFieldValues>
	}
}
