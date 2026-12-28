// Who calls `/v1`. The bearer token of an Application, never a cookie,
// an instance key or a session token. Read by the tRPC routes and by the upload route.
import { db, eq, users, verifyApplicationAccessToken } from '@faufil/db'
import { toApplicationPermissions } from '@faufil/domain'

import { applicationContext } from './application-context'
import type { PublicApiCaller } from './trpc'

export function presentedToken(headers: Headers): string | null {
	const match = /^Bearer\s+(\S+)\s*$/i.exec(headers.get('authorization') ?? '')
	return match?.[1] ?? null
}

export async function applicationOf(token: string | null): Promise<PublicApiCaller | null> {
	const verified = token ? await verifyApplicationAccessToken(token) : null
	if (!verified) return null
	const [user] = await db.select().from(users).where(eq(users.id, verified.userId))
	if (!user) return null
	return {
		clientId: verified.clientId,
		permissions: toApplicationPermissions(verified.scopes),
		internal: applicationContext(user, verified.clientId),
	}
}
