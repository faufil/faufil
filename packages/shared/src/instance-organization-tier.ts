// Un Gestionnaire d'instance change le Palier d'une Organisation
// (`TRIAL`, `FREE`, `PAID`), journalisé au Registre d'instance. Quitter `TRIAL`
// sort l'Organisation du balayage de suppression et lève la limite d'une seule
// Opération (les deux se lisent sur le Palier). Il efface aussi la fin prévue de
// ses Opérations : seul l'essai la pose, et le balayage de
// `operation-planned-end.ts` ne regarde pas le Palier. Revenir à `TRIAL` ne pose
// rien sur une Opération déjà ouverte : la limite vaut pour les ouvertures suivantes.
import { and, db, eq, operations, organizations } from '@faufil/db'
import type { OrganizationTier } from '@faufil/domain'
import { TRPCError } from '@trpc/server'

import { logInstanceAuditEvent } from './instance-audit'
import { isLiveOrganization } from './live-organization'
import type { CallOrigin } from './trpc-context'

export async function setInstanceOrganizationTier(input: {
	organizationId: string
	tier: OrganizationTier
	actorUserId: string
	origin?: CallOrigin
}): Promise<void> {
	const [org] = await db
		.select({ name: organizations.name, tier: organizations.tier })
		.from(organizations)
		.where(and(eq(organizations.id, input.organizationId), isLiveOrganization))
	if (!org) throw new TRPCError({ code: 'NOT_FOUND' })
	if (org.tier === input.tier) return
	await db.transaction(async (tx) => {
		await tx
			.update(organizations)
			.set({ tier: input.tier })
			.where(eq(organizations.id, input.organizationId))
		if (org.tier === 'TRIAL') {
			await tx
				.update(operations)
				.set({ plannedEndAt: null })
				.where(eq(operations.owningOrganizationId, input.organizationId))
		}
		await logInstanceAuditEvent(
			{
				actorUserId: input.actorUserId,
				origin: input.origin,
				action: 'organization.tierChanged',
				targetType: 'organization',
				targetId: input.organizationId,
				description: `Palier de l'Organisation ${org.name} : ${org.tier} → ${input.tier}`,
				metadata: { from: org.tier, to: input.tier },
			},
			tx,
		)
	})
}
