// The two Operation tools, shaped from several procedures each.
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import { type AgentSession, type CallResult, callProcedure } from './seam'
import { failure, refused, text } from './tool-results'

type Unknown = Record<string, unknown>
type OperationRow = Unknown & { id: string }

function operationLine(operation: OperationRow, myRole: unknown) {
	return {
		operationId: operation.id,
		name: operation.name,
		type: operation.type,
		status: operation.status,
		owningOrganizationId: operation.owningOrganizationId,
		myRole,
		assetCount: operation.assetCount,
		memberCount: operation.memberCount,
	}
}

const firstFailure = (results: CallResult[]) =>
	results.find((r): r is Extract<CallResult, { ok: false }> => !r.ok)

// The Operations where the Agent has a Role, then those of its Organizations where it has
// none (`myRole: null`): an Organization Editor sees them all, and enters one with
// `operationMember.selfPromote`. `listMine` alone answered an empty list.
export async function listOperations(session: AgentSession): Promise<CallToolResult> {
	const [mine, organizations] = await Promise.all([
		callProcedure(session, 'operationMember.listMine', undefined),
		callProcedure(session, 'organization.list', undefined),
	])
	if (!mine.ok) return refused(session, mine, undefined)
	if (!organizations.ok) return refused(session, organizations, undefined)
	const byOrganization = await Promise.all(
		(organizations.data as { id: string }[]).map((o) =>
			callProcedure(session, 'operation.list', { owningOrganizationId: o.id }),
		),
	)
	const orgFailed = firstFailure(byOrganization)
	if (orgFailed) return refused(session, orgFailed, undefined)

	const lines = new Map<string, ReturnType<typeof operationLine>>()
	for (const row of mine.data as { role: string; operation: OperationRow }[]) {
		lines.set(row.operation.id, operationLine(row.operation, row.role))
	}
	for (const result of byOrganization) {
		for (const operation of (result as { data: OperationRow[] }).data) {
			if (!lines.has(operation.id)) lines.set(operation.id, operationLine(operation, null))
		}
	}
	return text([...lines.values()])
}

type Position = { assetId: string; lat: number; lon: number; lastCapturedAt: Date }
type Status = { id: string; label: string | null; code: string | null }

function assetLine(
	asset: { id: string; name: string; statusId: string; teamId: string | null },
	statusOf: Map<string, Status>,
	positionOf: Map<string, Position>,
	now: number,
) {
	const position = positionOf.get(asset.id)
	const status = statusOf.get(asset.statusId)
	return {
		assetId: asset.id,
		name: asset.name,
		teamId: asset.teamId,
		// `assetStatus.list` has `label` (null when not renamed) and `code`, no `name`.
		status: status ? { label: status.label, code: status.code } : null,
		lastPosition: position
			? {
					lat: position.lat,
					lon: position.lon,
					capturedAt: position.lastCapturedAt,
					ageSeconds: Math.round((now - new Date(position.lastCapturedAt).getTime()) / 1000),
				}
			: null,
	}
}

export async function operationSummary(
	session: AgentSession,
	operationId: string,
): Promise<CallToolResult> {
	const input = { operationId }
	const results = await Promise.all([
		callProcedure(session, 'operation.get', { id: operationId }),
		callProcedure(session, 'asset.list', input),
		callProcedure(session, 'assetStatus.list', input),
		callProcedure(session, 'position.listCurrent', input),
		callProcedure(session, 'operationMember.list', input),
		callProcedure(session, 'logEntry.list', input),
	])
	const failed = firstFailure(results)
	if (failed) return refused(session, failed, input)
	const [operation, assets, statuses, positions, members, journal] = results.map(
		(r) => (r as { data: unknown }).data,
	)
	if (operation === null) return failure('NOT_FOUND', 'Operation not found')
	const statusOf = new Map((statuses as Status[]).map((s) => [s.id, s]))
	const positionOf = new Map((positions as Position[]).map((p) => [p.assetId, p]))
	const now = Date.now()
	return text({
		operation,
		assets: (assets as Parameters<typeof assetLine>[0][]).map((asset) =>
			assetLine(asset, statusOf, positionOf, now),
		),
		members: (members as Unknown[]).map((m) => ({
			userId: m.userId,
			name: m.userName,
			operationRole: m.role,
			organizationId: m.organizationId,
			isAgent: m.isAgent,
		})),
		recentJournal: (journal as Unknown[]).slice(0, 20),
	})
}
