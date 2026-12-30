import type { OrganizationTier } from '@faufil/domain'

// Au Registre d'instance, une demande d'essai ne garde pas l'adresse : la demande est
// supprimée à 180 jours, le Registre jamais. `targetId` désigne déjà l'invitation.
export function auditRecipient(email: string, tier: OrganizationTier): string {
	return tier === 'TRIAL' ? '' : ` pour ${email}`
}
