import { randomBytes } from 'node:crypto'

import { connectors, db, eq } from '@faufil/db'
import { CONNECTOR_KEY_PREFIX } from '@faufil/domain'

import { hashTrackerSecret } from './tracker-secret'

// A Connector key is `fck_` plus 32 random bytes. Only its sha256 is stored
// (`connectors.key_hash`), the same fast hash as a Tracker secret: the key is a 256-bit
// random token, not a password, so a slow hash would buy nothing.
export function generateConnectorKey(): string {
	return `${CONNECTOR_KEY_PREFIX}${randomBytes(32).toString('base64url')}`
}

export function hashConnectorKey(key: string): string {
	return hashTrackerSecret(key)
}

// The Connector a presented key belongs to, enabled or not, or null. `POST /v1/readings`
// authenticates with this; a replaced key no longer matches any row from the next call on.
export async function findConnectorByKey(
	key: string,
): Promise<typeof connectors.$inferSelect | null> {
	if (!key.startsWith(CONNECTOR_KEY_PREFIX)) return null
	const [connector] = await db
		.select()
		.from(connectors)
		.where(eq(connectors.keyHash, hashConnectorKey(key)))
	return connector ?? null
}
