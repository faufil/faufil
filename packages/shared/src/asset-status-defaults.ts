import type { AssetStatusCode } from '@faufil/domain'

// The single source of the 5-code mission-lifecycle default palette,
// consumed by both `organization.ts`'s `DEFAULT_ASSET_STATUS_TEMPLATES`
// (Organization-level, `provisionOrganization`) and `operation.ts`'s
// `DEFAULT_ASSET_STATUSES` (the label-carrying, unreachable-in-practice
// fallback for a template-less Organization, `operation.create`). Before this,
// those were two separately hand-maintained arrays: two changes landed the
// same day (2026-08-05), a palette rotation only reached one of the two,
// and nothing caught the divergence for two weeks.
// One array now, imported by both, makes that class of bug structurally
// impossible: there is no second place left to forget.
//
// Palette changed 2026-12-21 (Coordination redesign): darker,
// more separable hues for the redesigned Moyen cards (supersedes the 2026-08-20
// palette). Migration 0106 recolours every existing row to match.
export const ASSET_STATUS_DEFAULT_SEED = [
	{ code: 'available', color: '#15803d', isReserved: false },
	{ code: 'en_route', color: '#1d4ed8', isReserved: false },
	{ code: 'active', color: '#6d28d9', isReserved: false },
	{ code: 'unavailable', color: '#57534e', isReserved: false },
	{ code: 'out_of_service', color: '#b91c1c', isReserved: true },
] as const satisfies ReadonlyArray<{
	code: AssetStatusCode
	color: string
	isReserved: boolean
}>
