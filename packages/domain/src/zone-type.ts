import { z } from 'zod'

import { requireUpdateFields } from './update-input'
import { zoneKindSchema } from './zone'

// Border rendering style carried by a Zone Type (§5.3): a Zone
// has no icon (it's a polygon, not a point), so its catalog entry describes
// stroke/fill instead.
export const zoneStrokeStyleSchema = z.enum(['solid', 'dashed'])
export type ZoneStrokeStyle = z.infer<typeof zoneStrokeStyleSchema>

// CONTEXT.md — Zone Type Template: Organization-scoped catalog an Admin/Éditeur
// maintains, copied wholesale into an Operation's own Zone Types at
// operation.create time — same template/copy relationship as Asset Type
// Template/POI Type Template, applied to Zones (§5.3). Preliminary to the
// Zone-drawing ticket, which references `zoneTypeId`.
export const zoneTypeTemplateSchema = z.object({
	id: z.string().uuid(),
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	strokeColor: z.string().min(1),
	strokeStyle: zoneStrokeStyleSchema,
	strokeWidth: z.number().int().positive(),
	fillColor: z.string().min(1).nullable(),
	// Default kind seeded onto each Zone of this Type at drawing time
	// (overridable per Zone). For Zones the default kind *is* the danger/blocking
	// axis — no separate "dangerous" flag.
	defaultKind: zoneKindSchema,
	// Explicit catalog order, dense 0..n-1 within the scope. Every
	// `list` returns rows already sorted by it, so a client that ignores the field
	// still shows the right order.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type ZoneTypeTemplate = z.infer<typeof zoneTypeTemplateSchema>

export const createZoneTypeTemplateInputSchema = z.object({
	organizationId: z.string().uuid(),
	name: z.string().min(1),
	strokeColor: z.string().min(1),
	strokeStyle: zoneStrokeStyleSchema,
	strokeWidth: z.coerce.number().int().positive(),
	fillColor: z.string().min(1).nullable().optional(),
	defaultKind: zoneKindSchema.optional(),
})
export type CreateZoneTypeTemplateInput = z.infer<typeof createZoneTypeTemplateInputSchema>

export const updateZoneTypeTemplateInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		strokeColor: z.string().min(1).optional(),
		strokeStyle: zoneStrokeStyleSchema.optional(),
		strokeWidth: z.coerce.number().int().positive().optional(),
		fillColor: z.string().min(1).nullable().optional(),
		defaultKind: zoneKindSchema.optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateZoneTypeTemplateInput = z.infer<typeof updateZoneTypeTemplateInputSchema>

// CONTEXT.md — Zone Type: Operation-scoped copy of a Zone Type Template,
// independently editable/deletable from the moment it's copied — the one
// a Zone's `zoneTypeId` will actually reference.
export const zoneTypeSchema = z.object({
	id: z.string().uuid(),
	operationId: z.string().uuid(),
	name: z.string().min(1),
	strokeColor: z.string().min(1),
	strokeStyle: zoneStrokeStyleSchema,
	strokeWidth: z.number().int().positive(),
	fillColor: z.string().min(1).nullable(),
	// Operation copy of the Template's default kind; seeds each new
	// Zone of this Type at drawing time (overridable per Zone).
	defaultKind: zoneKindSchema,
	// Explicit catalog order, dense 0..n-1 within the scope. Every
	// `list` returns rows already sorted by it, so a client that ignores the field
	// still shows the right order.
	position: z.number().int().nonnegative(),
	createdAt: z.date(),
	updatedAt: z.date(),
})
export type ZoneType = z.infer<typeof zoneTypeSchema>

export const createZoneTypeInputSchema = z.object({
	operationId: z.string().uuid(),
	name: z.string().min(1),
	strokeColor: z.string().min(1),
	strokeStyle: zoneStrokeStyleSchema,
	strokeWidth: z.coerce.number().int().positive(),
	fillColor: z.string().min(1).nullable().optional(),
	defaultKind: zoneKindSchema.optional(),
})
export type CreateZoneTypeInput = z.infer<typeof createZoneTypeInputSchema>

export const updateZoneTypeInputSchema = z
	.object({
		id: z.string().uuid(),
		name: z.string().min(1).optional(),
		strokeColor: z.string().min(1).optional(),
		strokeStyle: zoneStrokeStyleSchema.optional(),
		strokeWidth: z.coerce.number().int().positive().optional(),
		fillColor: z.string().min(1).nullable().optional(),
		defaultKind: zoneKindSchema.optional(),
	})
	.superRefine(requireUpdateFields)
export type UpdateZoneTypeInput = z.infer<typeof updateZoneTypeInputSchema>

// The reorder payload: the complete ordered list of ids for
// one scope. Same contract as the POI and Moyen catalogs.
export const reorderZoneTypeTemplatesInputSchema = z.object({
	organizationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderZoneTypeTemplatesInput = z.infer<typeof reorderZoneTypeTemplatesInputSchema>

export const reorderZoneTypesInputSchema = z.object({
	operationId: z.string().uuid(),
	orderedIds: z.array(z.string().uuid()),
})
export type ReorderZoneTypesInput = z.infer<typeof reorderZoneTypesInputSchema>
