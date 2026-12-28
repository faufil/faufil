import { buildFieldAppInstallUrl, escapeHtml } from '@faufil/domain'

// Both invitation emails (operation-invitation.ts, organization-invitation.ts)
// had drifted independently before this: neither told the invitee where to get
// App Terrain, and the App PC link the invitee would eventually hit
// (field.faufil.org, bare) 404'd anyway. Centralized here so the two emails
// stay identical on this one paragraph instead of two hand-copied strings
// drifting apart again — same "one place builds it" precedent as
// buildFieldAppInstallUrl itself. The web link (built by each router's own
// invitation URL) stays the primary, first-shown path; this is the fallback
// paragraph naming which of the two links does what, so an invitee opening the
// email on their phone isn't left guessing which one to tap.
export function buildFieldAppInstallParagraphHtml(): string {
	const installUrl = escapeHtml(buildFieldAppInstallUrl())
	return `<p>Le lien ci-dessus s'ouvre dans un navigateur (Faufil Coordination). Si vous rejoignez depuis votre téléphone, installez d'abord Faufil Terrain : <a href="${installUrl}">${installUrl}</a>.</p>`
}
