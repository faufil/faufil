export {
	auth,
	markPasswordResetAsActivation,
	observeMagicLinkToken,
	observeResetPasswordUrl,
} from './auth'
export { findAgent } from './agents'
export { findTrainingCharacter } from './training-characters'
export {
	apiKeyLastFour,
	createUserApiKey,
	verifyUserApiKey,
	type ApiKeyLimits,
	type RateLimitedApiKey,
	type VerifiedApiKey,
} from './api-keys'
export * from './application-tokens'
export { hashApplicationClientSecret } from './application-client-secret'
export { db, pool } from './db'
export * from './asset-position-history-deletion'
export { sendEmail } from './email'
export { warmPositionsChunks } from './warm-positions-chunk'
export { warmAssetPositionHistoryChunks } from './warm-asset-position-history-chunk'
export * from './schema'
export * as schema from './schema'

// Re-exported (not imported directly from `drizzle-orm` by consumers) so every package
// building a query against these tables resolves to the exact same drizzle-orm instance —
// pnpm can otherwise install two separate instances of the "same" drizzle-orm version
// depending on which `kysely` peer each dependent resolves against, which makes table/column
// types structurally incompatible across packages (protected `Column.config` mismatch).
export {
	DrizzleQueryError,
	and,
	asc,
	count,
	desc,
	eq,
	exists,
	gt,
	gte,
	ilike,
	inArray,
	isNotNull,
	isNull,
	lt,
	lte,
	max,
	ne,
	not,
	or,
	sql,
} from 'drizzle-orm'
export type { SQL } from 'drizzle-orm'
export {
	LAST_ADMIN_ERROR_CODE,
	LastAdminError,
	findBlockingOrganizations,
} from './account-deletion'
export { ANONYMOUS_TEMPORARY_ASSET_NAME_SQL, renameTemporaryAssets } from './temporary-asset-rename'
