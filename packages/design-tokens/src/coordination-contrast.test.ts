import { describe, expect, it } from 'vitest'

import { semanticDark, semanticLight, warm } from './colors'
import { contrastRatio } from './contrast'
import { oklchToHex } from './oklch'
import { blend } from './status-badge'

const AA_NORMAL_TEXT = 4.5

// App Coordination text, in both themes, measured with axe on the settings screens.
// The fixes it guards: light `primary` a touch darker than primary[500] (active menu entry),
// light `destructive` darker than red[500] (red on the pink of a delete block), dark
// `destructive` lighter (red on its tint). The dark `destructiveForeground` stays white:
// App Terrain fills its danger controls with `dangerFill`, and App Coordination puts white
// text on red[500] in dark (organization-settings-parts.tsx, the missed-solo marker badge).
// A tinted surface (`bg-primary/12`, `bg-destructive/10`) is the color blended over what is
// under it, the way the browser paints it.
function over(color: string, alpha: number, surface: string): string {
	return blend(oklchToHex(color), alpha, oklchToHex(surface))
}

// The sidebar of the Organization and the Settings menu (index.css --sidebar).
const sidebar = { light: warm[50], dark: semanticDark.card }

// The tinted Button variant `destructive` (components/ui/button.tsx), at rest and on hover.
const destructiveButton = { light: [0.1, 0.15], dark: [0.15, 0.2] } as const

describe.each([
	['light', semanticLight, sidebar.light, destructiveButton.light],
	['dark', semanticDark, sidebar.dark, destructiveButton.dark],
] as const)('WCAG contrast, App Coordination text, %s', (_theme, t, side, button) => {
	it.each([
		['foreground on background', t.foreground, t.background],
		['foreground on card', t.foreground, t.card],
		['mutedForeground on background', t.mutedForeground, t.background],
		['mutedForeground on card', t.mutedForeground, t.card],
		['mutedForeground on muted', t.mutedForeground, t.muted],
		['accentForeground on accent', t.accentForeground, t.accent],
		['primary on card', t.primary, t.card],
		['primary on background', t.primary, t.background],
		[
			'active menu entry: primary on primary/12 over the sidebar',
			t.primary,
			over(t.primary, 0.12, side),
		],
		['primaryForeground on primary', t.primaryForeground, t.primary],
		['secondaryForeground on secondary', t.secondaryForeground, t.secondary],
		['warningForeground on warning', t.warningForeground, t.warning],
		['destructive on card', t.destructive, t.card],
		['destructive on background', t.destructive, t.background],
		[
			'delete block: destructive on destructive/12 over background',
			t.destructive,
			over(t.destructive, 0.12, t.background),
		],
		['destructive button at rest', t.destructive, over(t.destructive, button[0], t.card)],
		['destructive button on hover', t.destructive, over(t.destructive, button[1], t.card)],
	])('%s is at least 4.5:1', (_label, fg, bg) => {
		expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
	})
})
