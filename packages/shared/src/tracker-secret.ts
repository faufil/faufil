import { createHash, randomBytes } from 'node:crypto'

// Mints a fresh injection token for a provisioned Tracker. 32 bytes of CSPRNG
// entropy, url-safe so it drops cleanly into an `Authorization: Bearer`/`x-tracker-secret`
// header. Only the hash (and, for fakes, the clear value — see the schema note on
// `trackers.secret`) is persisted; the caller sees the clear token in the provisioning
// response.
export function generateTrackerSecret(): string {
	return randomBytes(32).toString('base64url')
}

// A Tracker's injection secret. It's a high-entropy random token (minted
// by the provisioning endpoint), not a low-entropy human password, so a fast
// one-way hash is the right primitive: bcrypt/argon exist to make brute force over a
// small password space slow, which buys nothing against a 256-bit random token.
//
// Only the hash is ever stored (`trackers.secret_hash`, unique). `tracker.report`
// hashes the presented token and resolves the Tracker by an indexed equality lookup
// on that hash — the clear secret never touches the database, and matching on the
// hash (not the secret) means the lookup can't leak the secret through timing.
export function hashTrackerSecret(secret: string): string {
	return createHash('sha256').update(secret).digest('hex')
}
