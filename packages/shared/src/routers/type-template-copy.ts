import {
	and,
	asc,
	assetTypeTemplates,
	assetTypes,
	db,
	eq,
	inArray,
	operations,
	poiTypeTemplates,
	poiTypes,
	zoneTypeTemplates,
	zoneTypes,
} from '@faufil/db'
import { generateId, nextPosition } from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { requireOperationRole, requireOrgRole } from '../authorization'
import { protectedProcedure, router } from '../trpc'

// The two on-demand copies of Type inheritance (CONTEXT.md, "Héritage de
// Type"): "Depuis les modèles" copies Templates of the owning Organization into an
// Operation, "Enregistrer comme modèle" copies one Operation Type into a new
// Template. Neither keeps a link, and a copy lands at the end of its catalog.
//
// The three catalogs share this code: a Template row and a Type row carry the same
// payload columns, only their scope column (organizationId / operationId) differs.
const CATALOGS = {
	asset: { templates: assetTypeTemplates, types: assetTypes },
	poi: { templates: poiTypeTemplates, types: poiTypes },
	zone: { templates: zoneTypeTemplates, types: zoneTypes },
}

export const typeCatalogSchema = z.enum(['asset', 'poi', 'zone'])
type TypeCatalog = z.infer<typeof typeCatalogSchema>

// Drizzle can't type a query over a union of tables. Every catalog is read through
// the Asset Type tables' shape, which has every column this file names (id, name,
// scope, position); the payload is copied as an opaque record.
function tablesOf(catalog: TypeCatalog) {
	return CATALOGS[catalog] as unknown as {
		templates: typeof assetTypeTemplates
		types: typeof assetTypes
	}
}

type Row = Record<string, unknown>

function payloadOf(row: Row): Row {
	const { id, organizationId, operationId, position, createdAt, updatedAt, ...payload } = row
	return payload
}

// What the "Depuis les modèles" list shows of a Template: its marker (icon for
// Moyens and POI, color for POI and Zones) and whether the name is already taken.
const templateChoiceSchema = z.object({
	id: z.string().uuid(),
	name: z.string(),
	icon: z.string().nullable(),
	color: z.string().nullable(),
	alreadyPresent: z.boolean(),
})

async function owningOrganizationOf(operationId: string): Promise<string> {
	const [operation] = await db
		.select({ owningOrganizationId: operations.owningOrganizationId })
		.from(operations)
		.where(eq(operations.id, operationId))
	if (!operation) throw new TRPCError({ code: 'NOT_FOUND' })
	// A dissolved owning Organization leaves no catalog to copy from or into.
	if (!operation.owningOrganizationId) throw new TRPCError({ code: 'PRECONDITION_FAILED' })
	return operation.owningOrganizationId
}

// Same door as creating a Type (asset-type.ts's requireAssetTypeEditScope).
async function requireTypeEditScope(
	session: Parameters<typeof requireOperationRole>[0],
	operationId: string,
) {
	await requireOperationRole(session, operationId, ['ADMIN', 'EDITOR'])
	return owningOrganizationOf(operationId)
}

const scopeInput = z.object({ operationId: z.string().uuid(), catalog: typeCatalogSchema })

export const typeTemplateCopyRouter = router({
	templates: protectedProcedure
		.input(scopeInput)
		.output(z.array(templateChoiceSchema))
		.query(async ({ ctx, input }) => {
			const organizationId = await requireTypeEditScope(ctx.session, input.operationId)
			const { templates, types } = tablesOf(input.catalog)
			const [rows, existing] = await Promise.all([
				db
					.select()
					.from(templates)
					.where(eq(templates.organizationId, organizationId))
					.orderBy(asc(templates.position), asc(templates.createdAt), asc(templates.id)),
				db.select({ name: types.name }).from(types).where(eq(types.operationId, input.operationId)),
			])
			const names = new Set(existing.map((row) => row.name))
			return rows.map((row) => {
				const record = row as Row
				return {
					id: row.id,
					name: row.name,
					icon: (record.icon as string | undefined) ?? null,
					color: ((record.color ?? record.strokeColor) as string | undefined) ?? null,
					alreadyPresent: names.has(row.name),
				}
			})
		}),

	copyFromTemplates: protectedProcedure
		.input(scopeInput.extend({ templateIds: z.array(z.string().uuid()).min(1).max(200) }))
		.output(z.object({ copied: z.number().int() }))
		.mutation(async ({ ctx, input }) => {
			const organizationId = await requireTypeEditScope(ctx.session, input.operationId)
			const { templates, types } = tablesOf(input.catalog)
			const ids = [...new Set(input.templateIds)]

			return db.transaction(async (tx) => {
				const rows = await tx
					.select()
					.from(templates)
					.where(and(eq(templates.organizationId, organizationId), inArray(templates.id, ids)))
					.orderBy(asc(templates.position), asc(templates.createdAt), asc(templates.id))
				// Another Organization's Template, or one deleted meanwhile: nothing is copied.
				if (rows.length !== ids.length) throw new TRPCError({ code: 'NOT_FOUND' })

				const existing = await tx
					.select({ position: types.position })
					.from(types)
					.where(eq(types.operationId, input.operationId))
				const start = nextPosition(existing.map((row) => row.position))
				await tx.insert(types).values(
					rows.map(
						(row, index) =>
							({
								...payloadOf(row),
								id: generateId(),
								operationId: input.operationId,
								position: start + index,
							}) as typeof types.$inferInsert,
					),
				)
				return { copied: rows.length }
			})
		}),

	saveAsTemplate: protectedProcedure
		.input(z.object({ catalog: typeCatalogSchema, typeId: z.string().uuid() }))
		.output(z.object({ id: z.string().uuid() }))
		.mutation(async ({ ctx, input }) => {
			const { templates, types } = tablesOf(input.catalog)
			const [type] = await db.select().from(types).where(eq(types.id, input.typeId))
			if (!type) throw new TRPCError({ code: 'NOT_FOUND' })
			const organizationId = await owningOrganizationOf(type.operationId)
			// The Organization's catalog is its Admins' (the button shows to them only).
			await requireOrgRole(ctx.session, organizationId, ['ADMIN'])

			const existing = await db
				.select({ position: templates.position })
				.from(templates)
				.where(eq(templates.organizationId, organizationId))
			const id = generateId()
			await db.insert(templates).values({
				...payloadOf(type),
				id,
				organizationId,
				position: nextPosition(existing.map((row) => row.position)),
			} as typeof templates.$inferInsert)
			return { id }
		}),
})
