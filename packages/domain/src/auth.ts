// The marker App Terrain's magic-link request carries so
// packages/db/src/auth.ts's shared `sendMagicLink` callback can tell it apart
// from App PC's request: a plain string literal independently
// retyped on both the sender (apps/field/src/lib/auth-client.ts) and checker
// (packages/db/src/auth.ts) sides would let a typo on either end silently
// fall through to the web-URL branch instead.
export const MAGIC_LINK_FIELD_CLIENT = 'field' as const

// The marker `apps/api/src/operation-public-link-exchange.ts` sets so
// `packages/db/src/auth.ts`'s shared `sendMagicLink` callback can recognize a
// mint-only request for a public-link service account and skip the send
// entirely (no real inbox exists behind that account) — a distinct literal from
// MAGIC_LINK_FIELD_CLIENT above, same independently-retyped-string risk this
// codebase already accepts for that one (sender and checker sides must agree
// byte-for-byte, a typo on either falls through to the "real" branches instead).
export const SERVICE_ACCOUNT_MAGIC_LINK_CLIENT = 'service-account' as const

// Fixed Faufil-project domain owning the Universal Link (iOS) / App
// Link (Android) association for App Terrain's magic-link email. Deliberately
// NOT the same as any self-hosted Organization's own FAUFIL_API_BASE_URL/
// FAUFIL_WEB_ORIGIN — this domain only opens the already-installed
// app or shows a generic fallback page, it never resolves business data
// itself, so it stays fixed across every deployment. The Faufil-project-owned
// `faufil.org` zone provides it — `field` is reserved for this
// association domain, distinct from `faufil.app` (App PC) and
// `api.faufil.app` (backend). Served by infra/k8s/universal-link.yaml, with
// its `.well-known/*` files and fallback pages under universal-link/. Mirrored
// as a literal (can't import a TS constant) in apps/field/ios's entitlements,
// apps/field/android's manifest, and universal-link/.well-known/*.
export const UNIVERSAL_LINK_DOMAIN = 'field.faufil.org' as const

// App Terrain's password-reset link, on the verified domain like the
// sign-in link (any app can declare `faufil://`). Shared by ForgotPasswordScreen,
// useResetPasswordDeepLink, packages/db/src/auth-reset-password-link.ts and universal-link/.
export const RESET_PASSWORD_PATH = '/reset-password'
export const RESET_PASSWORD_UNIVERSAL_LINK =
	`https://${UNIVERSAL_LINK_DOMAIN}${RESET_PASSWORD_PATH}` as const

// App Terrain's former `redirectTo`. Still accepted, never emailed.
export const LEGACY_RESET_PASSWORD_DEEP_LINK = 'faufil://reset-password' as const

// Operation Join Link's custom-scheme deep link, also mirrored in apps/field/ios's CFBundleURLTypes (already covers the whole
// `faufil://` scheme, no new entry needed there) and apps/field/android's
// AndroidManifest intent-filter (`faufil` scheme, already registered — only the
// `join` host is new). `apps/field/src/hooks/useOperationJoinLinkDeepLink.ts` is
// the one call site that actually checks it.
export const OPERATION_JOIN_LINK_DEEP_LINK = 'faufil://join' as const

// buildOperationJoinLinkUrl and parseOperationJoinLink.
export * from './operation-join-link-url'

// The tester install page, the one path on
// UNIVERSAL_LINK_DOMAIN meant to be opened directly rather than only through a
// deep link. Kept as its own named constant (not inlined into the builder
// below) so `auth.test.ts` can assert it against the actual set of paths
// `infra/k8s/universal-link.yaml` serves — that nginx config and App PC's old
// hardcoded `FIELD_APP_DOWNLOAD_URL` had silently drifted apart for two
// releases (the App PC link 404'd in production) with nothing to
// catch it.
export const FIELD_APP_INSTALL_PATH = '/install'

// The one link every "come join us" surface should show a coordinator: App PC's
// blocked-Acteur screen, the Organization Members panel and Operation Join
// Link dialog's copy/QR affordance, and both invitation emails. Centralized
// here for the same reason as buildOperationJoinLinkUrl — one place
// builds the URL, every consumer derives from it instead of reassembling the
// string (and drifting) independently.
export function buildFieldAppInstallUrl(): string {
	return `https://${UNIVERSAL_LINK_DOMAIN}${FIELD_APP_INSTALL_PATH}`
}
