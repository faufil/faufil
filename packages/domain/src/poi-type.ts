import { z } from 'zod'

import { iconNameSchema } from './icon'
import { requireUpdateFields } from './update-input'

// CONTEXT.md — POI Type Template: Organization-scoped catalog an Admin/Éditeur
// maintains, copied wholesale into an Operation's own POI Types at
// operation.create time — same template/copy relationship as Asset Type
// Template, applied to Points d'intérêt (name + icon + color, no routing
// profile). Not to be confused with the point/ligne/zone geometry kind
// (`poiGeometryKindSchema` in poi.ts) — this is a semantic category like
// "Poste de secours", independent of geometry.
export const poiTypeTemplateSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	icon: iconNameSchema,
	color: z.string().min(1),
	// Default `dangerous` seeded onto each POI of this Type at
	// placement (overridable per POI).
	dangerous: z.boolean(),
	// Explicit catalog order, dense 0..n-1 within the scope. Every
	// `list` returns rows already sorted by it, so a client that ignores the field
	// still shows the right order.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type PoiTypeTemplate = z.infer<typeof poiTypeTemplateSchema>

export const createPoiTypeTemplateInputSchema = z.object({
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	icon: iconNameSchema,
	color: z.string().min(1),
	dangerous: z.boolean().optional(),
})
export type CreatePoiTypeTemplateInput = z.infer<typeof createPoiTypeTemplateInputSchema>

export const updatePoiTypeTemplateInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		icon: iconNameSchema.optional(),
		color: z.string().min(1).optional(),
		dangerous: z.boolean().optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdatePoiTypeTemplateInput = z.infer<typeof updatePoiTypeTemplateInputSchema>

// CONTEXT.md — POI Type: Operation-scoped copy of a POI Type Template,
// independently editable/deletable from the moment it's copied — the one
// `pointsOfInterest.poiTypeId` actually references.
export const poiTypeSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	name: z.string().min(1),
	icon: iconNameSchema,
	color: z.string().min(1),
	// Operation copy of the Template's danger default; seeds each new
	// POI of this Type at placement (overridable per POI).
	dangerous: z.boolean(),
	// Explicit catalog order, dense 0..n-1 within the scope. Every
	// `list` returns rows already sorted by it, so a client that ignores the field
	// still shows the right order.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type PoiType = z.infer<typeof poiTypeSchema>

export const createPoiTypeInputSchema = z.object({
	operationId: z.string().uuid(),
	name: z.string().min(1),
	icon: iconNameSchema,
	color: z.string().min(1),
	dangerous: z.boolean().optional(),
})
export type CreatePoiTypeInput = z.infer<typeof createPoiTypeInputSchema>

export const updatePoiTypeInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		icon: iconNameSchema.optional(),
		color: z.string().min(1).optional(),
		dangerous: z.boolean().optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdatePoiTypeInput = z.infer<typeof updatePoiTypeInputSchema>

// The reorder payload: the complete ordered list of ids for
// one scope, not a move instruction. See `validateReorder` in ./catalog-ordering.
export const reorderPoiTypeTemplatesInputSchema = z.object({
	organizationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderPoiTypeTemplatesInput = z.infer<typeof reorderPoiTypeTemplatesInputSchema>

export const reorderPoiTypesInputSchema = z.object({
	operationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderPoiTypesInput = z.infer<typeof reorderPoiTypesInputSchema>
