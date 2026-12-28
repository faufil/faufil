import { z } from 'zod'

// The "Derniers comptes" encart of the instance admin Vue
// d'ensemble. This derivation runs client-side, unlike `deriveOrganizationHealth`
// (packages/shared/src/instance-organization-adoption.ts), which
// stays server-side and ships an already-computed `health`/`state` pair —
// `listUsers` only carries `operationCount`
// (not a precomputed status), so the rule engine has to run where the two
// inputs it needs (`operationCount`, `lastSessionAt`) already land: the card.
// It lives in @faufil/domain rather than @faufil/shared for the same reason
// organization-adoption's health *enum* does (its own test file's header) —
// the frontend never imports @faufil/shared, since its db dependency has no
// place in a browser bundle.
//
// `INACTIVE_USER_AFTER_DAYS` is the exact same 15-day reading the "À traiter"
// encart's `inactiveUsers` signal already uses (instance-attention-signals.ts):
// both import it from here, so the two encarts can't silently
// drift onto different thresholds.
export const INACTIVE_USER_AFTER_DAYS = 15
const RECENT_ACCOUNT_WARNING_AFTER_DAYS = 3

export const recentAccountStatusSchema = z.enum([
	'withoutOperation',
	'inactive',
	'neverLoggedIn',
	'active',
])
export type RecentAccountStatus = z.infer<typeof recentAccountStatusSchema>

// The pastille's tone — "withoutOperation"/"neverLoggedIn" and a 3-14 day
// "inactive" all read as the same orange warning; only a 15+ day "inactive"
// escalates to red. Computed once here, alongside the rest of the health
// rule table, rather than re-compared against the threshold a second time in
// the card's own rendering code.
export const recentAccountToneSchema = z.enum(['ok', 'warn', 'danger'])
export type RecentAccountTone = z.infer<typeof recentAccountToneSchema>

export interface RecentAccountStatusInput {
	operationCount: number
	lastSessionAt: Date | string | null
}

export interface RecentAccountStatusResult {
	status: RecentAccountStatus
	// Only set when `status === 'inactive'` — the "Inactif N j" pill's N.
	inactiveDays: number | null
	tone: RecentAccountTone
}

// The first rule that applies wins, same ordered-rule shape as
// `deriveOrganizationHealth`: "Sans Opération" always beats
// "Inactif", regardless of session recency.
export function deriveRecentAccountStatus(
	input: RecentAccountStatusInput,
	now: Date = new Date(),
): RecentAccountStatusResult {
	if (input.operationCount === 0) {
		return { status: 'withoutOperation', inactiveDays: null, tone: 'warn' }
	}

	if (!input.lastSessionAt) {
		return { status: 'neverLoggedIn', inactiveDays: null, tone: 'warn' }
	}

	const daysSinceSession = Math.floor(
		(now.getTime() - new Date(input.lastSessionAt).getTime()) / (24 * 60 * 60 * 1000),
	)
	if (daysSinceSession >= INACTIVE_USER_AFTER_DAYS) {
		return { status: 'inactive', inactiveDays: daysSinceSession, tone: 'danger' }
	}
	if (daysSinceSession >= RECENT_ACCOUNT_WARNING_AFTER_DAYS) {
		return { status: 'inactive', inactiveDays: daysSinceSession, tone: 'warn' }
	}
	return { status: 'active', inactiveDays: null, tone: 'ok' }
}
