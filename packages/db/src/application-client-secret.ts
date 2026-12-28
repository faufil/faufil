import { createHash, timingSafeEqual } from 'node:crypto'

// SHA-256, base64url without padding, of the secret without its prefix: the module's own
// `hashed` format, and the same as the tokens (application-tokens.ts).
export function hashApplicationClientSecret(secret: string): string {
	return createHash('sha256').update(secret).digest('base64url')
}

// A website Application's secret is stored hashed and never read back. Without the
// JWT plugin the module refuses `storeClientSecret: 'hashed'` (or a `hash` function) at
// start-up, because it would sign ID tokens with the secret. Faufil issues no ID token (no
// `openid` scope) and no end-session hint (`enableEndSession` stays off), the only two
// places the module reads a secret back. So the hash functions are added to this object
// after `oauthProvider()` has checked it: the module keeps the same object and, from then
// on, hashes on write and compares hashes at the token endpoint. Tested end to end in
// apps/api/src/application-declared.integration.test.ts.
export type ClientSecretStorage = {
	hash?: (secret: string) => Promise<string>
	verify?: (secret: string, stored: string) => Promise<boolean>
}

export function hashedClientSecretStorage(storage: ClientSecretStorage): void {
	storage.hash = async (secret) => hashApplicationClientSecret(secret)
	storage.verify = async (secret, stored) => {
		const given = Buffer.from(hashApplicationClientSecret(secret))
		const expected = Buffer.from(stored)
		return given.length === expected.length && timingSafeEqual(given, expected)
	}
}
