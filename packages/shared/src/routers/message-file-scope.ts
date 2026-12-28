import {
	type SQL,
	and,
	assets,
	db,
	eq,
	inArray,
	messages,
	operationOrganizations,
	or,
	organizations,
	teams,
} from '@faufil/db'
import {
	type MessageAudienceReader,
	type MessageAudienceTarget,
	canReadMessage,
} from '@faufil/domain'

import { threadKey } from './message-unread'

// The fils (threads) a reader may read, as one SQL condition on `messages`, so the
// Fichiers tab counts and pages in the database instead of fetching then filtering. Every
// thread of the Operation goes through `canReadMessage`, the one rule `message.list` applies:
// the two can't drift. Archived Moyens count too: their Messages stay readable.

export interface ReadableThreads {
	// `undefined` for an Admin, who reads every thread.
	condition: SQL | undefined
	// The name of each thread, keyed by `threadKey`. "Tous" has none (the client says it).
	labels: Map<string, string>
}

type TargetType = MessageAudienceTarget['targetType']

function target(type: TargetType, id: string, ownerOrganizationId: string): MessageAudienceTarget {
	return {
		targetType: type,
		targetOrganizationId: type === 'organization' ? id : null,
		targetTeamId: type === 'team' ? id : null,
		targetAssetId: type === 'asset' ? id : null,
		ownerOrganizationId,
	}
}

function targetId(target: MessageAudienceTarget): string | null {
	return target.targetOrganizationId ?? target.targetTeamId ?? target.targetAssetId
}

async function operationThreads(
	operationId: string,
): Promise<Array<{ target: MessageAudienceTarget; label: string }>> {
	const [participants, operationTeams, operationAssets] = await Promise.all([
		db
			.select({ id: operationOrganizations.organizationId, name: organizations.name })
			.from(operationOrganizations)
			.innerJoin(organizations, eq(organizations.id, operationOrganizations.organizationId))
			.where(eq(operationOrganizations.operationId, operationId)),
		db.select().from(teams).where(eq(teams.operationId, operationId)),
		db.select().from(assets).where(eq(assets.operationId, operationId)),
	])
	return [
		...participants.map((row) => ({
			target: target('organization', row.id, row.id),
			label: row.name,
		})),
		...operationTeams.map((row) => ({
			target: target('team', row.id, row.organizationId),
			label: row.name,
		})),
		...operationAssets.map((row) => ({
			target: target('asset', row.id, row.organizationId),
			label: row.name,
		})),
	]
}

const TARGET_COLUMN = {
	organization: messages.targetOrganizationId,
	team: messages.targetTeamId,
	asset: messages.targetAssetId,
} as const

// "Tous" is always readable; then each other kind of thread, by its ids.
function inThreads(readable: MessageAudienceTarget[]): SQL {
	const conditions: SQL[] = [eq(messages.targetType, 'operation')]
	for (const type of ['organization', 'team', 'asset'] as const) {
		const ids = readable
			.filter((t) => t.targetType === type)
			.map(targetId)
			.filter((id): id is string => id !== null)
		if (ids.length === 0) continue
		conditions.push(and(eq(messages.targetType, type), inArray(TARGET_COLUMN[type], ids)) as SQL)
	}
	return or(...conditions) as SQL
}

export async function readableThreads(
	operationId: string,
	reader: MessageAudienceReader,
): Promise<ReadableThreads> {
	const threads = await operationThreads(operationId)
	const labels = new Map(threads.map(({ target, label }) => [threadKey(target), label]))
	if (reader.role === 'ADMIN') return { condition: undefined, labels }
	const readable = threads.map(({ target }) => target).filter((t) => canReadMessage(t, reader))
	return { condition: inThreads(readable), labels }
}
