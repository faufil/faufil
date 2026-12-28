// A temporary Moyen is created under its person's name
// (`temporary-asset.ts`, `name: user.name`), so emptying `user_id` alone leaves the
// track nominative. Both anonymizations (the retention sweep and the account deletion)
// call this, inside their own transaction, to replace that name with
// « Moyen temporaire N ».

import { and, asc, eq, inArray } from 'drizzle-orm'

import type { db } from './db'
import { assets, logEntries } from './schema'
import { rewriteMessages } from './temporary-asset-message-rename'

export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

const PREFIX = 'Moyen temporaire '

// Matches only a name this function wrote: a Moyen renamed by hand is replaced too, since
// nothing tells whether it still holds a name. The SQL form serves the sweep's catch-up.
const ANONYMOUS_NAME = new RegExp(`^${PREFIX}([0-9]+)$`)
export const ANONYMOUS_TEMPORARY_ASSET_NAME_SQL = ANONYMOUS_NAME.source

interface PlannedRename {
	id: string
	oldName: string
	newName: string
}

function anonymousNumber(name: string): number | null {
	const match = ANONYMOUS_NAME.exec(name)
	return match ? Number(match[1]) : null
}

interface AssetRow {
	id: string
	name: string
	operationId: string
	temporary: boolean
}

// N follows creation order within the Operation, from the first free number, and never
// reuses a number already carried by one of its Moyens. Two Moyens named alike by hand
// do not share it: the first keeps it, the next is renumbered. Pure, so the numbering
// is tested without a database.
export function planTemporaryAssetNames(
	operationAssets: AssetRow[],
	toRename: Set<string>,
): PlannedRename[] {
	const holder = new Map<number, string>()
	for (const asset of operationAssets) {
		const n = anonymousNumber(asset.name)
		if (n !== null && !holder.has(n)) holder.set(n, asset.id)
	}
	const plan: PlannedRename[] = []
	let next = 1
	for (const asset of operationAssets) {
		if (!toRename.has(asset.id) || !asset.temporary) continue
		const n = anonymousNumber(asset.name)
		if (n !== null && holder.get(n) === asset.id) continue
		while (holder.has(next)) next++
		holder.set(next, asset.id)
		plan.push({ id: asset.id, oldName: asset.name, newName: `${PREFIX}${next}` })
	}
	return plan
}

// Each occurrence of any of `names` becomes `replacement`, in one pass: a name that is
// part of the replacement (« Moyen ») is never replaced twice. Exact text, no pattern.
export function replaceNames(text: string, names: string[], replacement: string): string {
	const searched = [...new Set(names.filter((name) => name.length > 0))].sort(
		(a, b) => b.length - a.length,
	)
	if (searched.length === 0) return text
	const escaped = searched.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
	return text.replace(new RegExp(escaped.join('|'), 'g'), replacement)
}

// Renames the given `temporary` Moyens (others are ignored), the `system` Journal entries that
// target them (`manual` ones stay as written) and the Messages that join or mention them.
// Running it twice changes nothing: an already anonymous name is skipped.
export async function renameTemporaryAssets(tx: Transaction, assetIds: string[]): Promise<number> {
	if (assetIds.length === 0) return 0
	const targets = await tx
		.select({ operationId: assets.operationId })
		.from(assets)
		.where(and(inArray(assets.id, assetIds), eq(assets.temporary, true)))
	const operationIds = [...new Set(targets.map((row) => row.operationId))]
	if (operationIds.length === 0) return 0

	// Every Moyen of those Operations, archived included, in creation order: taken numbers.
	const rows = await tx
		.select({
			id: assets.id,
			name: assets.name,
			operationId: assets.operationId,
			temporary: assets.temporary,
		})
		.from(assets)
		.where(inArray(assets.operationId, operationIds))
		.orderBy(asc(assets.createdAt), asc(assets.id))

	const toRename = new Set(assetIds)
	let renamed = 0
	for (const operationId of operationIds) {
		const plan = planTemporaryAssetNames(
			rows.filter((row) => row.operationId === operationId),
			toRename,
		)
		for (const { id, oldName, newName } of plan) {
			await tx.update(assets).set({ name: newName, updatedAt: new Date() }).where(eq(assets.id, id))
			await rewriteJournal(tx, id, oldName, newName)
			await rewriteMessages(tx, operationId, id, newName) // its place and `@` mentions
			renamed++
		}
	}
	return renamed
}

// `target_label` is the Moyen's name when the entry was written, which for a Moyen
// renamed by hand is the person's name rather than the current one: both are replaced
// in `content`.
async function rewriteJournal(
	tx: Transaction,
	assetId: string,
	oldName: string,
	newName: string,
): Promise<void> {
	const entries = await tx
		.select({ id: logEntries.id, content: logEntries.content, targetLabel: logEntries.targetLabel })
		.from(logEntries)
		.where(
			and(
				eq(logEntries.kind, 'system'),
				eq(logEntries.targetType, 'asset'),
				eq(logEntries.targetId, assetId),
			),
		)
	for (const entry of entries) {
		const names = entry.targetLabel === null ? [oldName] : [oldName, entry.targetLabel]
		await tx
			.update(logEntries)
			.set({
				content: replaceNames(entry.content, names, newName),
				targetLabel: entry.targetLabel === null ? null : newName,
			})
			.where(eq(logEntries.id, entry.id))
	}
}
