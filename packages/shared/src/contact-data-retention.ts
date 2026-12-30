// Les demandes d'essai et les retours d'expérience sont gardés 180 jours, puis supprimés.
// Les textes RGPD de l'essai annoncent cette durée : une demande garde l'adresse de la
// personne invitée, un retour son nom, son appareil et le journal de diagnostic joint.
//
// Seule la suppression est ici : `now` et `retentionDays` s'injectent pour tester sans
// attendre. La tâche quotidienne `purge-expired-contact-data` l'appelle
// (apps/api/scripts/purge-expired-contact-data.ts).

import {
	and,
	db,
	eq,
	feedback,
	isNotNull,
	lt,
	lte,
	or,
	organizationProvisioningInvites,
} from '@faufil/db'

export const CONTACT_DATA_RETENTION_DAYS = 180

const DAY_MS = 24 * 60 * 60 * 1000

const cutoffOf = (now: Date, retentionDays: number) =>
	new Date(now.getTime() - retentionDays * DAY_MS)

// Supprime les invitations `TRIAL` créées avant la limite et déjà utilisées, révoquées ou
// expirées. Une invitation encore valide reste, quel que soit son âge, et les autres
// Paliers ne sont pas concernés. L'Organisation créée ne dépend pas de la ligne
// (`organization_id` pointe de l'invitation vers l'Organisation, pas l'inverse).
export async function purgeExpiredTrialInvites(
	now: Date = new Date(),
	retentionDays: number = CONTACT_DATA_RETENTION_DAYS,
): Promise<number> {
	const t = organizationProvisioningInvites
	const deleted = await db
		.delete(t)
		.where(
			and(
				eq(t.tier, 'TRIAL'),
				lt(t.createdAt, cutoffOf(now, retentionDays)),
				or(isNotNull(t.usedAt), isNotNull(t.revokedAt), lte(t.expiresAt, now)),
			),
		)
		.returning({ id: t.id })
	return deleted.length
}

// Supprime les retours créés avant la limite, quel que soit leur statut.
export async function purgeExpiredFeedback(
	now: Date = new Date(),
	retentionDays: number = CONTACT_DATA_RETENTION_DAYS,
): Promise<number> {
	const deleted = await db
		.delete(feedback)
		.where(lt(feedback.createdAt, cutoffOf(now, retentionDays)))
		.returning({ id: feedback.id })
	return deleted.length
}
