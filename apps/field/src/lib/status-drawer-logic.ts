import type { AssetStatusCode } from '@faufil/domain'

// The client-side status machine behind the « Moi » status drawer.
// Pure and keyed by `code` (the 5-status lifecycle axis), independent of React and
// of the per-Operation label/color, so the recommend/lock/other categorization is
// unit-testable without a render. Mirrors the matrix validated in the design.

// Canonical display order for the 5 lifecycle codes.
export const ASSET_STATUS_CODE_ORDER: readonly AssetStatusCode[] = [
	'available',
	'en_route',
	'active',
	'unavailable',
	'out_of_service',
]

// The manually-picked statuses surfaced first for a given current status.
export const RECOMMENDED: Record<AssetStatusCode, readonly AssetStatusCode[]> = {
	available: ['active', 'unavailable'],
	en_route: ['active'],
	active: ['available', 'unavailable'],
	unavailable: ['available'],
	out_of_service: ['available'],
}

// Statuses the mission lifecycle drives automatically (assignment → en_route →
// active); a responder doesn't pick these by hand, so when they're neither the
// current status nor recommended they show as locked/pedagogical, not tappable.
export const AUTO_CODES: readonly AssetStatusCode[] = ['available', 'en_route', 'active']

// The manual off-ramps (pause / mark unusable) — always a deliberate action.
// `unavailable` is an indefinite Pause applied in one tap; there
// are no longer any duration presets (the timer idea was dropped after field
// testing), so this list is the whole off-ramp story.
export const OFF_RAMP_CODES: readonly AssetStatusCode[] = ['unavailable', 'out_of_service']

export function isRecommended(current: AssetStatusCode, code: AssetStatusCode): boolean {
	return RECOMMENDED[current].includes(code)
}

// « Piloté par la mission »: an auto-managed status that is neither current nor
// recommended right now — shown greyed/non-interactive to teach auto-vs-manual.
export function isLocked(current: AssetStatusCode, code: AssetStatusCode): boolean {
	return code !== current && AUTO_CODES.includes(code) && !isRecommended(current, code)
}

// « Actions »: a manual off-ramp that is neither current nor recommended.
export function isOther(current: AssetStatusCode, code: AssetStatusCode): boolean {
	return code !== current && !AUTO_CODES.includes(code) && !isRecommended(current, code)
}

export interface CategorizedStatuses {
	recommended: AssetStatusCode[]
	locked: AssetStatusCode[]
	other: AssetStatusCode[]
}

// Split every code except the current one into the drawer's three sections, each
// in canonical order. The current status is excluded (it already headers the list).
export function categorizeStatuses(current: AssetStatusCode): CategorizedStatuses {
	const recommended: AssetStatusCode[] = []
	const locked: AssetStatusCode[] = []
	const other: AssetStatusCode[] = []
	for (const code of ASSET_STATUS_CODE_ORDER) {
		if (code === current) continue
		if (isRecommended(current, code)) recommended.push(code)
		else if (isLocked(current, code)) locked.push(code)
		else if (isOther(current, code)) other.push(code)
	}
	// `recommended` follows the RECOMMENDED array's own priority order rather than
	// the canonical one (the design leads with the single most-likely next status).
	recommended.sort((a, b) => RECOMMENDED[current].indexOf(a) - RECOMMENDED[current].indexOf(b))
	return { recommended, locked, other }
}
