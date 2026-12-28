import { escapeHtml } from '@faufil/domain'

export function passwordResetEmail(url: string): { subject: string; html: string } {
	return {
		subject: 'Réinitialisation de votre mot de passe Faufil',
		html: `<p>Faufil</p><p>Cliquez sur ce lien pour choisir un nouveau mot de passe : <a href="${escapeHtml(url)}">Réinitialiser mon mot de passe</a></p><p>Ce lien expire dans 1 heure et ne peut être utilisé qu'une seule fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p><p>— L'équipe Faufil</p>`,
	}
}

// The admin `provisionOrg` creates is always ADMIN of their new Organization
// (see apps/api/src/provision-org.ts's header comment: "The admin becomes ADMIN of
// their Org"), so the role can be stated plainly here rather than threaded through
// `PasswordResetActivationContext` for a single caller that only ever has one role.
export function activationEmail(
	url: string,
	organizationName: string,
): { subject: string; html: string } {
	return {
		subject: `Bienvenue sur Faufil — activez votre compte (${organizationName})`,
		html: `<p>Faufil</p><p>Un compte vient d'être créé pour vous au sein de l'organisation « ${escapeHtml(organizationName)} », avec le rôle d'Administrateur. Choisissez votre mot de passe pour l'activer, vous pourrez ensuite créer des Opérations et inviter des membres.</p><p><a href="${escapeHtml(url)}">Activer mon compte</a></p><p>Ce lien expire dans 1 heure et ne peut être utilisé qu'une seule fois.</p><p>— L'équipe Faufil</p>`,
	}
}
