import { z } from 'zod'

import { iconNameSchema } from './icon'
import { requireUpdateFields } from './update-input'

// ORS routing profile (§5.4, future) — not yet enforced by any routing engine,
// carried on the Type now so a later ORS integration doesn't need a migration.
export const assetTypeProfileSchema = z.enum([
	'pedestrian',
	'vehicle',
	'heavy_vehicle',
	'nautical',
	'aerial',
])
export type AssetTypeProfile = z.infer<typeof assetTypeProfileSchema>

// CONTEXT.md — Asset Type Template: Organization-scoped catalog an Admin/Éditeur
// maintains, copied wholesale into an Operation's own Asset Types at
// operation.create time. Never
// referenced directly by an Asset — see Asset Type below.
export const assetTypeTemplateSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	profile: assetTypeProfileSchema,
	icon: iconNameSchema,
	// Explicit catalog order, dense 0..n-1 within the scope. Every
	// `list` returns rows already sorted by it, so a client that ignores the field
	// still shows the right order.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type AssetTypeTemplate = z.infer<typeof assetTypeTemplateSchema>

export const createAssetTypeTemplateInputSchema = z.object({
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	profile: assetTypeProfileSchema,
	icon: iconNameSchema,
})
export type CreateAssetTypeTemplateInput = z.infer<typeof createAssetTypeTemplateInputSchema>

export const updateAssetTypeTemplateInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		profile: assetTypeProfileSchema.optional(),
		icon: iconNameSchema.optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateAssetTypeTemplateInput = z.infer<typeof updateAssetTypeTemplateInputSchema>

// CONTEXT.md — Asset Type: Operation-scoped copy of an Asset Type Template,
// independently editable/deletable from the moment it's copied — the one
// `assets.assetTypeId` actually references.
export const assetTypeSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	name: z.string().min(1),
	profile: assetTypeProfileSchema,
	icon: iconNameSchema,
	// Explicit catalog order, dense 0..n-1 within the scope. Every
	// `list` returns rows already sorted by it, so a client that ignores the field
	// still shows the right order.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type AssetType = z.infer<typeof assetTypeSchema>

export const createAssetTypeInputSchema = z.object({
	operationId: z.string().uuid(),
	name: z.string().min(1),
	profile: assetTypeProfileSchema,
	icon: iconNameSchema,
})
export type CreateAssetTypeInput = z.infer<typeof createAssetTypeInputSchema>

export const updateAssetTypeInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		profile: assetTypeProfileSchema.optional(),
		icon: iconNameSchema.optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateAssetTypeInput = z.infer<typeof updateAssetTypeInputSchema>

// The reorder payload: the complete ordered list of ids for
// one scope, not a move instruction. Same contract as the POI catalogs.
export const reorderAssetTypeTemplatesInputSchema = z.object({
	organizationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderAssetTypeTemplatesInput = z.infer<typeof reorderAssetTypeTemplatesInputSchema>

export const reorderAssetTypesInputSchema = z.object({
	operationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderAssetTypesInput = z.infer<typeof reorderAssetTypesInputSchema>
