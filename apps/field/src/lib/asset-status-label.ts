import { isSeedStatusLabel } from '@faufil/domain'

// Resolve an Asset Status's display label. A pure
// function, independent of React, so the fallback logic is unit-testable without
// a component render.
//
// Rule (label authority and i18n): an explicit (non-null) `label` is
// **authoritative** and rendered verbatim — the org/operation's chosen wording
// ("En rando", "Sur l'air") wins. A null `label` means "not customized": fall
// back to the per-locale default translation keyed by `code`
// (`assets.statusDefaults.<code>`). This corrects the earlier behaviour where the
// `code` translation wrongly won over a customized label. `code` is retained for
// behaviour (transitions, badge/dispatch logic) but no longer overrides display.
export function resolveAssetStatusLabel(
	t: (key: string) => string,
	status: { label: string | null; code: string | null },
): string {
	// Explicit label is verbatim and authoritative (the French seed is not one).
	if (status.label !== null && !isSeedStatusLabel(status.code, status.label)) return status.label
	// A null label + null code shouldn't occur (a codeless custom status always
	// carries a verbatim label); return empty rather than translate a null code.
	if (!status.code) return ''
	// Null label + a code → the per-locale default. i18next returns the key itself
	// when no translation exists; with no verbatim label to fall back to, that key
	// is its own missing-translation signal.
	return t(`assets.statusDefaults.${status.code}`)
}
