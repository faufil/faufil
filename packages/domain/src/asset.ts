import { z } from 'zod'
import { requireUpdateFields } from './update-input'

// Stable identifiers for the 5 seeded default Asset statuses,
// each mapped to an `assets.statusDefaults.<code>` i18n key. A custom status
// (created from scratch, or a default one edited away from its seeded text) has
// no code and renders its `label` verbatim — see CONTEXT.md's Asset Status entry.
// (mission-lifecycle axis) — `moving` (a GPS fact, not a business
// status) and `waiting` (merged into `available`) are dropped; `en_route`
// (has a target, heading to it) and `unavailable` (temporarily out, recoverable)
// take their place.
export const assetStatusCodeSchema = z.enum([
	'available',
	'en_route',
	'active',
	'unavailable',
	'out_of_service',
])
export type AssetStatusCode = z.infer<typeof assetStatusCodeSchema>

// per-Operation configurable status list, not a fixed enum.
// `label` is a nullable override: null = "not customized" (the
// client resolves `assets.statusDefaults.<code>` per locale), non-null = verbatim
// and authoritative over the `code` translation. Copied as-is from the owning
// Organization's asset_status_templates at operation.create.
export const assetStatusDefinitionSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	label: z.string().min(1).nullable(),
	color: z.string().min(1),
	isReserved: z.boolean(),
	code: assetStatusCodeSchema.nullable(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type AssetStatusDefinition = z.infer<typeof assetStatusDefinitionSchema>

// Organization-scoped Asset Status template, mirror of
// assetTypeTemplateSchema. Constrained to the 5 lifecycle codes (so `code` is the
// non-nullable enum, unlike a per-Operation definition whose `code` is nullable
// for from-scratch statuses). `label` is nullable: null = "not customized" (App
// Terrain translates via `assets.statusDefaults.<code>`), non-null = verbatim.
export const assetStatusTemplateSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	code: assetStatusCodeSchema,
	label: z.string().min(1).nullable(),
	color: z.string().min(1),
	isReserved: z.boolean(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type AssetStatusTemplate = z.infer<typeof assetStatusTemplateSchema>

// The Organization editor mutation: **relabel + recolor only**.
// The axis is a fixed 5-code backbone, so `code`/`isReserved` are immutable and
// absent here (there is no create/delete either). `label` accepts an empty string
// as the "reset to the translatable default" gesture, normalized to null (= not
// customized → resolved per locale via `assets.statusDefaults.<code>`); a non-empty
// string is a verbatim override.
export const updateAssetStatusTemplateInputSchema = z.object({
	id: z.string().uuid(),
	label: z
		.string()
		.nullable()
		.transform((value) => (value === '' ? null : value)),
	color: z.string().min(1),
})
export type UpdateAssetStatusTemplateInput = z.infer<typeof updateAssetStatusTemplateInputSchema>

// CONTEXT.md — Asset (formerly "Moyen"): physical tracked resource,
// directly and permanently attached to an Organization and an Operation
// — both immutable after creation, so `updateAssetInputSchema`
// deliberately omits them. `assetTypeId` references an Operation-scoped Asset
// Type (see asset-type.ts) — formerly a free-text
// `type` column.
export const assetSchema = z.object({
	id: z.string().uuid(),
	name: z.string().min(1),
	assetTypeId: z.string().uuid(),
	organizationId: z.string().uuid(),
	operationId: z.string().uuid(),
	teamId: z.string().uuid().nullable(),
	statusId: z.string().uuid(),
	// A `temporary` Moyen is one auto-created for a single joining User
	// (named after them), not a durable multi-crew resource. Surfaced on the read
	// schema so the PC can style these "personal" Moyens more lightly than real ones.
	temporary: z.boolean(),
	// Explicit catalog order, dense 0..n-1 within the Asset's own
	// scope: its Team if it has one, or the Operation's "sans équipe" bucket
	// otherwise (each Team, and that bucket, is its own périmètre — see the
	// migration's backfill). Every `list` returns rows already sorted by it.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type Asset = z.infer<typeof assetSchema>

// The "Aucune équipe" <option value=""> submits an empty string, not `undefined` — a
// union+transform (not `z.preprocess`, which would collapse the tRPC-inferred input
// type to `unknown`) maps it away so "no team selected" validates instead of being
// silently rejected.
const optionalTeamId = z
	.union([z.literal(''), z.string().uuid()])
	.optional()
	.transform((value) => (value === '' ? undefined : value))

export const createAssetInputSchema = z.object({
	name: z.string().min(1),
	assetTypeId: z.string().uuid(),
	organizationId: z.string().uuid(),
	operationId: z.string().uuid(),
	teamId: optionalTeamId,
	statusId: z.string().uuid(),
})
export type CreateAssetInput = z.infer<typeof createAssetInputSchema>

export const updateAssetInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		assetTypeId: z.string().uuid().optional(),
		teamId: optionalTeamId.nullable(),
		statusId: z.string().uuid().optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateAssetInput = z.infer<typeof updateAssetInputSchema>

// The reorder payload: the complete ordered list of ids
// for one scope. `teamId` (nullable) picks which périmètre is being reordered — a
// specific Team, or the Operation's "sans équipe" bucket when null — since unlike
// the Type catalogs, an Asset's ordering scope is narrower than its Operation.
export const reorderAssetsInputSchema = z.object({
	operationId: z.string().uuid(),
	teamId: z.string().uuid().nullable(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderAssetsInput = z.infer<typeof reorderAssetsInputSchema>

// What happened to a `temporary` Moyen the last User just left, returned
// alongside the reassignment/approval that vacated it. `deleted`: it had no
// History and was removed outright (no operator action needed). `archive-suggested`:
// it carries History, was left untouched, and the App PC should offer the operator
// who made the change to archive it (via `asset.archive`).
export const temporaryAssetCleanupSchema = z.object({
	action: z.enum(['deleted', 'archive-suggested']),
	assetId: z.string().uuid(),
	assetName: z.string(),
})
export type TemporaryAssetCleanup = z.infer<typeof temporaryAssetCleanupSchema>
