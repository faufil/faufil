// Many guards throw a bare `TRPCError({ code: 'FORBIDDEN' })`, whose message is the
// code itself: the Agent read `FORBIDDEN: FORBIDDEN` and could not tell why. A refusal
// without a message gets one sentence per code, and a FORBIDDEN says which Role the Agent
// holds in the Operation or Organization the call aimed at.
import { type AgentSession, callProcedure } from './seam'

export type Refusal = { code: string; message: string }

const isBlank = ({ code, message }: Refusal) => !message.trim() || message.trim() === code

const NOT_ALLOWED = 'Your Role does not allow this.'

function targetOf(input: unknown): { operationId?: string; organizationId?: string } {
	if (!input || typeof input !== 'object') return {}
	const fields = input as Record<string, unknown>
	const pick = (value: unknown) => (typeof value === 'string' ? value : undefined)
	return {
		operationId: pick(fields.operationId),
		organizationId: pick(fields.organizationId) ?? pick(fields.owningOrganizationId),
	}
}

async function operationRoleSentence(session: AgentSession, operationId: string) {
	const mine = await callProcedure(session, 'operationMember.listMine', undefined)
	if (!mine.ok) return ''
	const row = (mine.data as { role: string; operation: { id: string } }[]).find(
		(r) => r.operation.id === operationId,
	)
	return row
		? ` Your Operation Role in this Operation is ${row.role}.`
		: ' You have no Role in this Operation.'
}

async function organizationRoleSentence(session: AgentSession, organizationId?: string) {
	const organizations = await callProcedure(session, 'organization.list', undefined)
	if (!organizations.ok) return ''
	const rows = organizations.data as { id: string; name: string; myRole: string | null }[]
	if (organizationId) {
		const row = rows.find((o) => o.id === organizationId)
		return row?.myRole
			? ` Your Organization Role in this Organization is ${row.myRole}.`
			: ' You are not a member of this Organization.'
	}
	if (rows.length === 0) return ' You belong to no Organization.'
	return ` Your Organization Roles: ${rows.map((o) => `${o.name} (${o.myRole})`).join(', ')}.`
}

async function forbiddenText(session: AgentSession, input: unknown) {
	const { operationId, organizationId } = targetOf(input)
	const roles = operationId
		? await operationRoleSentence(session, operationId)
		: await organizationRoleSentence(session, organizationId)
	return NOT_ALLOWED + roles
}

// The message the Agent reads for a refused call: the procedure's own when it has one.
export async function refusalText(
	session: AgentSession,
	refusal: Refusal,
	input: unknown,
): Promise<string> {
	if (!isBlank(refusal)) return refusal.message
	if (refusal.code === 'FORBIDDEN') return forbiddenText(session, input)
	if (refusal.code === 'NOT_FOUND') return 'This object does not exist or is not visible to you.'
	return refusal.message
}
