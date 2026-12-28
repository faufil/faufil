import { createHash, randomBytes } from 'node:crypto'

// Mints a fresh visitor secret for a public link, same shape as
// tracker-secret.ts's generateTrackerSecret: 32 bytes of CSPRNG entropy,
// url-safe so it drops cleanly into the URL *fragment* the caller-side page
// reads it from (never the path/query, see the exchange route's own header
// comment). Only the hash is ever required to authenticate; the clear value is
// additionally persisted in `operationPublicLinks.secret` when — and only
// when — the link's own `operationType` snapshot is TRAINING (DB CHECK
// `operation_public_links_secret_training_only`), so an Admin can re-copy a
// prospect's link weeks later.
export function generatePublicLinkSecret(): string {
	return randomBytes(32).toString('base64url')
}

// A public link's visitor secret is a high-entropy random token
// (minted by `create`/`rotate` above), not a low-entropy human password, so a
// fast one-way hash is the right primitive — same reasoning as
// tracker-secret.ts's hashTrackerSecret: bcrypt/argon exist to make brute
// force over a small password space slow, which buys nothing against a
// 256-bit random token.
//
// Only the hash is ever stored (`operationPublicLinks.secretHash`, unique).
// The exchange route (`apps/api/src/operation-public-link-exchange.ts`) hashes
// the presented secret and resolves the link by an indexed equality lookup on
// that hash — it doesn't have the link's id to look up by first, which is
// exactly why this column is `unique`, and matching on the hash (not the
// secret) means the lookup can't leak the secret through timing.
export function hashPublicLinkSecret(secret: string): string {
	return createHash('sha256').update(secret).digest('hex')
}
