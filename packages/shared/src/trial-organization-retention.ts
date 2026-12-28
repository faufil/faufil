// Une Organisation `TRIAL` est supprimée 180 jours après la
// clôture de son Opération, par le même chemin que `organization.delete`
// (`deleteOrganization`) : son historique reste dans les Opérations qu'elle
// partage. Les comptes Utilisateurs restent (entité globale à l'instance). Chaque
// suppression écrit une ligne au Registre d'instance.
// Planification externe, comme les autres balayages : voir
// `apps/api/scripts/sweep-operation-history-retention.ts`, qui l'appelle.
import { and, db, eq, operations, organizations } from '@faufil/db'
import { ORGANIZATION_DELETION_BLOCKED_BY_SAFETY } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { isLiveOrganization } from './live-organization'
import { deleteOrganization } from './organization-deletion'

export const TRIAL_ORGANIZATION_RETENTION_DAYS = 180

// Acteur du Registre pour une action déclenchée par la tâche planifiée : pas
// de compte, la colonne n'a pas de clé étrangère.
export const SYSTEM_AUDIT_ACTOR = 'system'

const DAY_MS = 24 * 60 * 60 * 1000

// Date de suppression prévue d'une Organisation `TRIAL`, ou `null` tant qu'elle
// n'est pas clôturée : il faut au moins une Opération, toutes clôturées (donc
// toutes datées), et l'échéance part de la dernière clôture.
export function trialOrganizationDeletionDate(
	tier: string,
	ops: ReadonlyArray<{ status: string; closedAt: Date | null }>,
): Date | null {
	if (tier !== 'TRIAL' || ops.length === 0) return null
	let latest = 0
	for (const op of ops) {
		if (op.status !== 'CLOSED' || op.closedAt === null) return null
		latest = Math.max(latest, op.closedAt.getTime())
	}
	return new Date(latest + TRIAL_ORGANIZATION_RETENTION_DAYS * DAY_MS)
}

export interface SweepTrialOrganizationsResult {
	scanned: number
	deleted: number
}

export async function sweepExpiredTrialOrganizations(
	now: Date = new Date(),
): Promise<SweepTrialOrganizationsResult> {
	const rows = await db
		.select({
			id: organizations.id,
			name: organizations.name,
			tag: organizations.tag,
			status: operations.status,
			closedAt: operations.closedAt,
		})
		.from(organizations)
		.leftJoin(operations, eq(operations.owningOrganizationId, organizations.id))
		.where(and(eq(organizations.tier, 'TRIAL'), isLiveOrganization))

	const byOrg = new Map<
		string,
		{ name: string; tag: string; ops: Array<{ status: string; closedAt: Date | null }> }
	>()
	for (const row of rows) {
		const entry = byOrg.get(row.id) ?? { name: row.name, tag: row.tag, ops: [] }
		if (row.status !== null) entry.ops.push({ status: row.status, closedAt: row.closedAt })
		byOrg.set(row.id, entry)
	}

	let deleted = 0
	for (const [id, org] of byOrg) {
		const due = trialOrganizationDeletionDate('TRIAL', org.ops)
		if (due === null || due > now) continue
		try {
			await deleteOrganization({
				organizationId: id,
				actorUserId: SYSTEM_AUDIT_ACTOR,
				audit: {
					action: 'organization.trialDeleted',
					description: `Suppression de l'Organisation d'essai ${org.name} (${org.tag}), 180 jours après la clôture`,
					metadata: { deletionDueAt: due.toISOString() },
				},
			})
		} catch (error) {
			// A safety follow-up still running: the next run tries again.
			if (error instanceof TRPCError && error.message === ORGANIZATION_DELETION_BLOCKED_BY_SAFETY)
				continue
			throw error
		}
		deleted++
	}
	return { scanned: byOrg.size, deleted }
}
