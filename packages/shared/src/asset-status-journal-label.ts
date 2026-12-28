import type { AssetStatusCode } from '@faufil/domain'

// French name of each default status, the wording the Journal uses (the
// Journal is written in French on the server; screens translate the code per
// locale instead). Same wording as `operation.ts`'s documentary fallback seed.
const ASSET_STATUS_DEFAULT_LABELS_FR = {
	available: 'Disponible',
	en_route: 'En route',
	active: 'Actif',
	unavailable: 'Indisponible',
	out_of_service: 'Hors service',
} as const satisfies Record<AssetStatusCode, string>

// The status name written in a Journal line. A customized label wins
// as written; an uncustomized one (label null) gets its French
// default name instead of the raw code ("Drone → unavailable").
export function assetStatusJournalLabel(
	status: { label: string | null; code: string | null } | undefined,
): string {
	if (!status) return ''
	if (status.label) return status.label
	if (!status.code) return ''
	return Object.hasOwn(ASSET_STATUS_DEFAULT_LABELS_FR, status.code)
		? ASSET_STATUS_DEFAULT_LABELS_FR[status.code as AssetStatusCode]
		: status.code
}
