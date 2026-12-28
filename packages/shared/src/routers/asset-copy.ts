// « Reprendre des moyens » : copy an Organization's Moyens from a previous
// Operation into this one. Both doors are checked on every call: edit scope on the
// current Operation for this Organization, membership of the source Operation.

import { and, assets, count, db, eq, ne, operationMembers, operations } from '@faufil/db'
import {
	type AssetCopySource,
	assetCopyInputSchema,
	assetCopyNameKey,
	assetCopyPreviewInputSchema,
	assetCopyPreviewSchema,
	assetCopyResultSchema,
	assetCopySourceSchema,
	assetCopySourcesInputSchema,
} from '@faufil/domain'
import { TRPCError } from '@trpc/server'
import { z } from 'zod'

import { copyAssets, copyableAssetsOf, loadSourceAssets, presentAssetNameKeys } from '../asset-copy'
import { requireCopyTarget, requireOpenOperation } from '../asset-copy-access'
import { type requireOperationEditScope, requireOperationMembership } from '../authorization'
import { emitAssetCreated, emitTeamCreated } from '../realtime-events'
import { logSystemEvent } from '../system-journal'
import { protectedProcedure, router } from '../trpc'
import { assetImportProcedures } from './asset-import'

type Session = Parameters<typeof requireOperationEditScope>[0]

async function requireCopySource(session: Session, operationId: string, sourceId: string) {
	if (sourceId === operationId) throw new TRPCError({ code: 'BAD_REQUEST' })
	await requireOperationMembership(session, sourceId)
	const [source] = await db
		.select({ name: operations.name })
		.from(operations)
		.where(eq(operations.id, sourceId))
	if (!source) throw new TRPCError({ code: 'NOT_FOUND' })
	return source
}

export function assetsCopiedDescription(copied: number, sourceName: string): string {
	return `${copied} ${copied > 1 ? 'moyens repris' : 'moyen repris'} de « ${sourceName} ».`
}

export const assetCopyRouter = router({
	// The Operations one can take Moyens back from, the most recent first: any status,
	// never the current one, only those the caller is a member of and where this
	// Organization has at least one copyable Moyen.
	sources: protectedProcedure
		.input(assetCopySourcesInputSchema)
		.output(z.array(assetCopySourceSchema))
		.query(async ({ ctx, input }) => {
			await requireCopyTarget(ctx.session, input.operationId, input.organizationId)
			const rows = await db
				.select({
					id: operations.id,
					name: operations.name,
					createdAt: operations.createdAt,
					activatedAt: operations.activatedAt,
					assetCount: count(assets.id),
				})
				.from(operations)
				.innerJoin(
					operationMembers,
					and(
						eq(operationMembers.operationId, operations.id),
						eq(operationMembers.userId, ctx.session.user.id),
					),
				)
				.innerJoin(assets, copyableAssetsOf(operations.id, input.organizationId))
				.where(ne(operations.id, input.operationId))
				.groupBy(operations.id)
			return rows
				.map(
					(row): AssetCopySource => ({
						id: row.id,
						name: row.name,
						date: row.activatedAt ?? row.createdAt,
						assetCount: row.assetCount,
					}),
				)
				.sort((a, b) => b.date.getTime() - a.date.getTime())
		}),

	preview: protectedProcedure
		.input(assetCopyPreviewInputSchema)
		.output(assetCopyPreviewSchema)
		.query(async ({ ctx, input }) => {
			await requireCopyTarget(ctx.session, input.operationId, input.organizationId)
			await requireCopySource(ctx.session, input.operationId, input.sourceOperationId)
			const sources = await loadSourceAssets(input.sourceOperationId, input.organizationId)
			const present = await presentAssetNameKeys(input.operationId, input.organizationId)
			const teams = new Map<string, string>()
			for (const source of sources) {
				if (source.teamId && source.teamName !== null) teams.set(source.teamId, source.teamName)
			}
			return {
				teams: [...teams].map(([id, name]) => ({ id, name })),
				assets: sources.map(({ teamName: _teamName, ...source }) => ({
					...source,
					alreadyPresent: present.has(assetCopyNameKey(source.name)),
				})),
			}
		}),

	// At most 200 Moyens, in one transaction. An id that isn't a copyable Moyen of this
	// Organization in the source Operation fails the whole call: nothing is copied.
	copy: protectedProcedure
		.input(assetCopyInputSchema)
		.output(assetCopyResultSchema)
		.mutation(async ({ ctx, input }) => {
			await requireCopyTarget(ctx.session, input.operationId, input.organizationId)
			const source = await requireCopySource(
				ctx.session,
				input.operationId,
				input.sourceOperationId,
			)
			await requireOpenOperation(input.operationId)

			const assetIds = [...new Set(input.assetIds)]
			const sources = await loadSourceAssets(
				input.sourceOperationId,
				input.organizationId,
				assetIds,
			)
			if (sources.length !== assetIds.length) throw new TRPCError({ code: 'NOT_FOUND' })

			const copied = await copyAssets({
				operationId: input.operationId,
				organizationId: input.organizationId,
				sources,
			})

			for (const team of copied.teams) emitTeamCreated(team)
			for (const asset of copied.assets) emitAssetCreated(asset)
			logSystemEvent({
				operationId: input.operationId,
				actorId: ctx.session.user.id,
				code: 'ASSETS_COPIED',
				description: assetsCopiedDescription(copied.assets.length, source.name),
				visibility: 'OPERATION',
			})
			return { copied: copied.assets.length }
		}),
	...assetImportProcedures,
})
