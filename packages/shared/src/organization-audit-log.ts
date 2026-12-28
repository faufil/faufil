// Registre d'audit d'Organisation — voir `packages/db/src/schema.ts`,
// `organizationAuditLog`, pour pourquoi ce n'est pas le Journal (`logEntries`,
// strictement scopé à une Opération). Écrit et attendu (pas fire-and-forget comme
// `logSystemEvent`) : contrairement à une entrée de Journal, la valeur de ce
// registre est justement de ne jamais perdre silencieusement une action sensible
// d'administration — une écriture qui échoue doit faire échouer la mutation
// qu'elle accompagne plutôt que de laisser un acte de révocation sans trace.
import { db, organizationAuditLog } from '@faufil/db'
import { generateId } from '@faufil/domain'

export interface LogOrganizationAuditEventInput {
	organizationId: string
	actorUserId: string
	action: string
	description: string
	targetUserId?: string
}

export async function logOrganizationAuditEvent(
	input: LogOrganizationAuditEventInput,
): Promise<void> {
	await db.insert(organizationAuditLog).values({
		id: generateId(),
		organizationId: input.organizationId,
		actorUserId: input.actorUserId,
		targetUserId: input.targetUserId ?? null,
		action: input.action,
		description: input.description,
	})
}
