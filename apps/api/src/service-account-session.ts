import { auth, observeMagicLinkToken } from '@faufil/db'
import { SERVICE_ACCOUNT_MAGIC_LINK_CLIENT } from '@faufil/domain'

// Mint a session for the service account via the magic-link
// plugin's verify half, without ever sending a real email (the account has
// no real inbox): `observeMagicLinkToken` captures the token
// `sendMagicLink` (packages/db/src/auth.ts) would otherwise have emailed,
// gated on `SERVICE_ACCOUNT_MAGIC_LINK_CLIENT` so it never fires for an
// ordinary human sign-in sharing the same process. Reset to null in
// `finally` — this observer is process-global and must not leak across
// requests (same discipline as provision-org.ts's own
// observeResetPasswordUrl usage).
//
// Returns `null` when no token was captured, otherwise the verify response's
// `set-cookie` header (itself possibly `null`).
export async function mintServiceAccountSession(
	serviceEmail: string,
): Promise<{ setCookie: string | null } | null> {
	let capturedToken: string | null = null
	try {
		observeMagicLinkToken(({ email, token }) => {
			if (email.toLowerCase() === serviceEmail.toLowerCase()) capturedToken = token
		})
		await auth.api.signInMagicLink({
			body: { email: serviceEmail, metadata: { client: SERVICE_ACCOUNT_MAGIC_LINK_CLIENT } },
			headers: new Headers(),
		})
		if (!capturedToken) return null

		const verifyResponse = await auth.api.magicLinkVerify({
			query: { token: capturedToken },
			headers: new Headers(),
			asResponse: true,
		})
		return { setCookie: verifyResponse.headers.get('set-cookie') }
	} finally {
		observeMagicLinkToken(null)
	}
}
