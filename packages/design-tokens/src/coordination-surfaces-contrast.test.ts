import { describe, expect, it } from 'vitest'

import { amber, blue, primary, semanticDark, semanticLight } from './colors'
import { contrastRatio } from './contrast'
import { oklchToHex } from './oklch'
import { blend } from './status-badge'

const AA_NORMAL_TEXT = 4.5

// Five App Coordination surfaces wrote a light-theme colour in hard (`bg-white/70`,
// `bg-amber-50`, `bg-blue-50`...) and put light text on a light fill in dark theme. Each now
// takes a theme token; this measures the text on it, in both themes, the way the browser
// paints a translucent fill: blended over what is under it.
function over(color: string, alpha: number, surface: string): string {
	return blend(oklchToHex(color), alpha, surface.startsWith('#') ? surface : oklchToHex(surface))
}

// The map attribution strip (map-attribution-line.tsx, `bg-card/95 text-muted-foreground`)
// sits on any map pixel: a white road map, a black aerial photo.
const MAP_ATTRIBUTION_ALPHA = 0.95
const MAP_PIXELS = ['#ffffff', '#000000', '#808080']

// The import notices (import-summary-step.tsx, copied-summary.tsx): `bg-warning/15` inside the
// dialog (a card), icon `text-amber-700`, `dark:text-warning`.
const NOTICE_ALPHA = 0.15
const noticeIcon = { light: amber[700], dark: semanticDark.warning }

// Journal levels 1 and 2 (journal-panel.tsx), on an entry card.
const TINT_ALPHA_DARK = 0.15

describe.each([
	['light', semanticLight, noticeIcon.light],
	['dark', semanticDark, noticeIcon.dark],
] as const)('WCAG contrast, App Coordination surfaces, %s', (_theme, t, icon) => {
	it.each(MAP_PIXELS)('map attribution over a %s pixel', (pixel) => {
		expect(
			contrastRatio(t.mutedForeground, over(t.card, MAP_ATTRIBUTION_ALPHA, pixel)),
		).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
	})

	it.each([
		// A closed Operation in « Mes opérations » (operation-list-item.tsx, `bg-muted`).
		['closed Operation row: mutedForeground on muted', t.mutedForeground, t.muted],
		['closed Operation row: foreground on muted', t.foreground, t.muted],
		// The Sortie en solo badge on an Asset marker (asset-marker-badges-view.tsx, `bg-card`).
		['solo badge: cardForeground on card', t.cardForeground, t.card],
		[
			'import notice: foreground on warning/15',
			t.foreground,
			over(t.warning, NOTICE_ALPHA, t.card),
		],
		[
			'import notice: mutedForeground on warning/15',
			t.mutedForeground,
			over(t.warning, NOTICE_ALPHA, t.card),
		],
		['import notice icon on warning/15', icon, over(t.warning, NOTICE_ALPHA, t.card)],
	])('%s is at least 4.5:1', (_label, fg, bg) => {
		expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
	})
})

describe('WCAG contrast, Journal levels 1 and 2', () => {
	it.each([
		['level 1, light: blue-700 on blue-50', blue[700], oklchToHex(blue[50])],
		[
			'level 1, dark: blue-300 on blue-500/15',
			blue[300],
			over(blue[500], TINT_ALPHA_DARK, semanticDark.card),
		],
		['level 2, light: primary-700 on primary-50', primary[700], oklchToHex(primary[50])],
		[
			'level 2, dark: primary-300 on primary-500/15',
			primary[300],
			over(primary[500], TINT_ALPHA_DARK, semanticDark.card),
		],
	])('%s is at least 4.5:1', (_label, fg, bg) => {
		expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT)
	})
})
