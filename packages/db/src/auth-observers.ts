// Inert observation seam for the reset link. The cloud provisioning
// CLI (apps/api/scripts/provision-org.ts) needs the *exact* URL Better Auth just
// generated so it can print it to stdout as a manual fallback while OVH email
// deliverability (SPF/DKIM) is still being set up. This lets it read the next
// generated URL without reconstructing Better Auth's token format; it is null on
// every normal code path and fires synchronously, before the email send, so the URL
// is captured even if delivery then fails.
type ResetPasswordUrlObserver = (info: { email: string; url: string }) => void
let resetPasswordUrlObserver: ResetPasswordUrlObserver | null = null
export function observeResetPasswordUrl(observer: ResetPasswordUrlObserver | null): void {
	resetPasswordUrlObserver = observer
}
export function notifyResetPasswordUrl(info: { email: string; url: string }): void {
	resetPasswordUrlObserver?.(info)
}

// Same process-global seam shape as the observer above, running the other
// direction: `provisionOrg` creates a brand-new account and sends its activation link
// through this exact same Better Auth call (`requestPasswordReset`) a genuine "forgot
// password" request goes through — `./auth.ts`'s `sendResetPassword` gets only { user,
// url, token } either way, and Better Auth's `request-password-reset` endpoint takes no
// metadata to tell the two apart. `provisionOrg` declares the case explicitly, for one
// email, right before firing the request, and clears it once the send has happened —
// guarded on email match so a stray concurrent reset for someone else can't be
// mis-captured, the same guard `provisionOrg` already applies to the URL observer.
export interface PasswordResetActivationContext {
	email: string
	organizationName: string
}
let pendingActivation: PasswordResetActivationContext | null = null
export function markPasswordResetAsActivation(
	context: PasswordResetActivationContext | null,
): void {
	pendingActivation = context
}
export function getPendingActivation(): PasswordResetActivationContext | null {
	return pendingActivation
}

// Same process-global observation seam shape as
// observeResetPasswordUrl above, for the one other place this codebase mints a
// session server-side without a real send: the public-link exchange route
// (apps/api/src/operation-public-link-exchange.ts) needs the exact magic-link
// `token` `./auth.ts`'s `sendMagicLink` would have emailed, so it can turn around and
// call `auth.api.magicLinkVerify({ query: { token } })` itself, entirely
// in-process — the service account behind a public link has no real inbox to
// receive anything. Null on every other code path; the exchange route resets it
// to null in a `finally`, mirroring provision-org.ts's own discipline for
// observeResetPasswordUrl.
type MagicLinkTokenObserver = (info: { email: string; token: string }) => void
let magicLinkTokenObserver: MagicLinkTokenObserver | null = null
export function observeMagicLinkToken(observer: MagicLinkTokenObserver | null): void {
	magicLinkTokenObserver = observer
}
export function notifyMagicLinkToken(info: { email: string; token: string }): void {
	magicLinkTokenObserver?.(info)
}
