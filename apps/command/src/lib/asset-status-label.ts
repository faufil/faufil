import { isSeedStatusLabel } from '@faufil/domain'

// Resolve an Asset Status's display label on the PC, mirroring
// App Terrain's `apps/field/src/lib/asset-status-label.ts`. An explicit (non-null)
// `label` is authoritative and rendered verbatim; a null `label` means "not
// customized" and resolves the per-locale default `assets.statusDefaults.<code>`.
// A pure function so it's unit-testable and can be applied once at the
// `assetStatus.list` boundary, keeping every downstream `{status.label}` render
// site (badges, dropdowns, dialogs) unchanged.
export function resolveAssetStatusLabel(
	t: (key: string) => string,
	status: { label: string | null; code: string | null },
): string {
	if (status.label !== null && !isSeedStatusLabel(status.code, status.label)) return status.label
	if (!status.code) return ''
	return t(`assets.statusDefaults.${status.code}`)
}
