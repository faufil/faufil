import { z } from 'zod'

import { mapLayerLegendUrlInputSchema } from './map-layer-legend'
import { isValidMapLayerUrlTemplate } from './map-layer-url'
import { requireUpdateFields } from './update-input'

export * from './map-layer-legend'
export * from './map-layer-url'

// A sentinel message, not a generic "invalid" — the client resolves this to
// the exact remedy copy from design 2e (packages/i18n), never displays it raw.
export const INVALID_MAP_LAYER_URL_TEMPLATE = 'invalid-map-layer-url-template'

const mapLayerUrlTemplateSchema = z
	.string()
	.min(1)
	.refine(isValidMapLayerUrlTemplate, { message: INVALID_MAP_LAYER_URL_TEMPLATE })

// 10-100 — the opacity slider's own range (design 2d/1a), both for the
// Organization's stored default and for a coordinator's per-device override.
export const mapLayerOpacitySchema = z.number().int().min(10).max(100)

// CONTEXT.md — Calque de référence Template: the Organization-scoped catalog
// an Admin maintains (Paramètres d'Organisation › Calques), copied wholesale
// into an Operation's own map_layers at operation.create time — same
// template/copy relationship as Asset/POI/Zone Type Template
// (a calque was first a live reference).
export const mapLayerTemplateSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	sourceLabel: z.string().min(1),
	urlTemplate: mapLayerUrlTemplateSchema,
	attribution: z.string().min(1),
	legendUrl: z.string().nullable(),
	defaultOpacity: mapLayerOpacitySchema,
	// Explicit catalog order, dense 0..n-1 within the scope.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
})
export type MapLayerTemplate = z.infer<typeof mapLayerTemplateSchema>

// No `.default(100)` here — a `.default()` makes drizzle-kit/tRPC's *input*
// type optional (pre-parse) while `z.infer` (what useCreateEntityDialog's
// generic keys off) reflects the *output* type instead, which the client
// mutation's inferred variables type then rejects at the callsite (the
// z.date() lesson, same shape: a schema-level default that only client code
// consumes is safer as the dialog's own `defaultValues`, see
// map-layer-dialogs.tsx). The column itself still carries a DB default.
export const createMapLayerTemplateInputSchema = z.object({
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	sourceLabel: z.string().min(1),
	urlTemplate: mapLayerUrlTemplateSchema,
	attribution: z.string().min(1),
	legendUrl: mapLayerLegendUrlInputSchema,
	defaultOpacity: mapLayerOpacitySchema,
})
export type CreateMapLayerTemplateInput = z.infer<typeof createMapLayerTemplateInputSchema>

export const updateMapLayerTemplateInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		sourceLabel: z.string().min(1).optional(),
		urlTemplate: mapLayerUrlTemplateSchema.optional(),
		attribution: z.string().min(1).optional(),
		legendUrl: mapLayerLegendUrlInputSchema,
		defaultOpacity: mapLayerOpacitySchema.optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateMapLayerTemplateInput = z.infer<typeof updateMapLayerTemplateInputSchema>

// The complete ordered list of ids for one Organization's catalog, not a
// "move X to index Y" — same contract as the Type templates' reorder
// (packages/domain/src/catalog-ordering.ts).
export const reorderMapLayerTemplatesInputSchema = z.object({
	organizationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderMapLayerTemplatesInput = z.infer<typeof reorderMapLayerTemplatesInputSchema>

// CONTEXT.md — Calque de référence: an Operation-scoped copy of a Calque de
// référence Template, made automatically when the Operation is created from
// its owning Organization's current templates at that moment.
// Fully independent from then on — this is what the map's Calques control and
// `mapLayer.list` actually read, never a Template directly.
export const mapLayerSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	name: z.string().min(1),
	sourceLabel: z.string().min(1),
	urlTemplate: mapLayerUrlTemplateSchema,
	attribution: z.string().min(1),
	legendUrl: z.string().nullable(),
	defaultOpacity: mapLayerOpacitySchema,
	// The Operation's own copy of the catalog order,
	// snapshotted from the Template at creation and independent thereafter.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
})
export type MapLayer = z.infer<typeof mapLayerSchema>

export const createMapLayerInputSchema = z.object({
	operationId: z.string().uuid(),
	// The Calque to file the source in; omitted = root.
	layerId: z.string().uuid().nullable().optional(),
	name: z.string().min(1),
	sourceLabel: z.string().min(1),
	urlTemplate: mapLayerUrlTemplateSchema,
	attribution: z.string().min(1),
	legendUrl: mapLayerLegendUrlInputSchema,
	defaultOpacity: mapLayerOpacitySchema,
})
export type CreateMapLayerInput = z.infer<typeof createMapLayerInputSchema>

export const updateMapLayerInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		sourceLabel: z.string().min(1).optional(),
		urlTemplate: mapLayerUrlTemplateSchema.optional(),
		attribution: z.string().min(1).optional(),
		legendUrl: mapLayerLegendUrlInputSchema,
		defaultOpacity: mapLayerOpacitySchema.optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateMapLayerInput = z.infer<typeof updateMapLayerInputSchema>

// See reorderMapLayerTemplatesInputSchema above;
// the Operation's copy reorders on exactly the same contract, independently
// of its source catalog.
export const reorderMapLayersInputSchema = z.object({
	operationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderMapLayersInput = z.infer<typeof reorderMapLayersInputSchema>
