// « Importer des moyens » from a file read in the browser: only strings reach
// the server, checked again by assetImportInputSchema. Part of the `assetCopy` router
// (routers/asset-copy.ts): same doors, transaction and real-time events as a copy. The
// file name is never logged.

import { and, assetTypes, db, eq, inArray } from '@faufil/db'
import { assetImportInputSchema, assetImportResultSchema } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { requireCopyTarget, requireOpenOperation } from '../asset-copy-access'
import { createAssets } from '../asset-insert'
import { emitAssetCreated, emitTeamCreated } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure } from '../trpc'

export function assetsImportedDescription(imported: number): string {
	return `${imported} ${imported > 1 ? 'moyens importés' : 'moyen importé'} depuis un fichier.`
}

// Every Type named by the rows belongs to this Operation; a single foreign one refuses
// the whole file.
async function requireOperationTypes(operationId: string, assetTypeIds: string[]) {
	const ids = [...new Set(assetTypeIds)]
	const rows = await db
		.select({ id: assetTypes.id })
		.from(assetTypes)
		.where(and(eq(assetTypes.operationId, operationId), inArray(assetTypes.id, ids)))
	if (rows.length !== ids.length) {
		throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown asset type' })
	}
}

export const assetImportProcedures = {
	createMany: protectedProcedure
		.input(assetImportInputSchema)
		.output(assetImportResultSchema)
		.mutation(async ({ ctx, input }) => {
			await requireCopyTarget(ctx.session, input.operationId, input.organizationId)
			await requireOpenOperation(input.operationId)
			await requireOperationTypes(
				input.operationId,
				input.rows.map((row) => row.assetTypeId),
			)

			const created = await createAssets(input)

			for (const team of created.teams) emitTeamCreated(team)
			for (const asset of created.assets) emitAssetCreated(asset)
			logSystemEvent({
				operationId: input.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSETS_IMPORTED',
				description: assetsImportedDescription(created.assets.length),
				visibility: 'OPERATION',
			})
			return { imported: created.assets.length }
		}),
}
