// Every call made with an instance API key lands in the Instance Audit Log with
// origin `apiKey`. A call that succeeds is recorded by the procedure it reached (it knows
// what it did: see organizationProvisioningInvite.create). A call that FAILS (refused
// before any resolver runs, or rejected by one) is recorded here, from the tRPC error
// hook: a key probing procedures it may not use is exactly what an operator wants to see.
// A call with an unknown or revoked key has no identifiable owner, so it has no actor to
// attribute and is not recorded.
import { logInstanceAuditEvent } from '@faufil/shared'
import type { Context } from '@faufil/shared'

export async function auditFailedApiKeyCall(input: {
	ctx: Context | undefined
	path: string | undefined
	errorCode: string
}): Promise<void> {
	const { ctx } = input
	if (!ctx?.apiKey || !ctx.session) return
	await logInstanceAuditEvent({
		actorUserId: ctx.session.user.id,
		origin: 'apiKey',
		action: 'apiKey.call.failed',
		targetType: 'instanceApiKey',
		targetId: ctx.apiKey.id,
		description: `Appel en échec par clé d'API (${input.errorCode}) : ${input.path ?? 'procédure inconnue'}`,
		metadata: { apiKeyId: ctx.apiKey.id, path: input.path ?? null, code: input.errorCode },
	})
}
