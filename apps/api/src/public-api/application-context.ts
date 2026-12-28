// The context the internal procedures see for a call through `/v1`. A user
// (the person, or one of their Personnages), with origin `application` and no request
// headers, so no cookie rides along.
import type { users } from '@faufil/db'

import type { PublicApiCaller } from './trpc'

export function applicationContext(
	user: typeof users.$inferSelect,
	clientId: string,
): PublicApiCaller['internal'] {
	const now = new Date()
	const session = {
		id: `application:${clientId}:${user.id}`,
		token: '',
		userId: user.id,
		createdAt: now,
		updatedAt: now,
		expiresAt: now,
	}
	return { session: { session, user }, origin: 'application', application: { clientId } }
}
