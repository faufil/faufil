// Shared by `operationPublicLink.revoke` and `instanceAgent.disable`: revoking a
// public link also cuts the live sessions of its service account, so a view already open
// loses access immediately.
import { db, eq, operationPublicLinks, sessions } from '@faufil/db'

import { revokeSession } from './session-revocation'

export async function revokePublicLinkAndSessions(link: {
	id: string
	serviceUserId: string
}): Promise<void> {
	await db
		.update(operationPublicLinks)
		.set({ revokedAt: new Date() })
		.where(eq(operationPublicLinks.id, link.id))

	const liveSessions = await db
		.select({ id: sessions.id })
		.from(sessions)
		.where(eq(sessions.userId, link.serviceUserId))
	for (const liveSession of liveSessions) {
		await revokeSession(liveSession.id, link.serviceUserId)
	}
}
