// Non-regression guard for the WCAG AA contrast audit of App Terrain's semantic
// color pairs. A pair listed here must stay at or above its threshold — 4.5:1 for
// normal text (WCAG 1.4.3), 3:1 for meaningful non-text boundaries (WCAG 1.4.11).
// Add a pair here whenever a new always-visible text/background or meaningful-border
// combination is introduced, so a future palette tweak can't silently regress
// accessibility the way the audit found it already had.

import { describe, expect, it } from 'vitest'
import { semanticLight, warm } from './colors'
import { contrastRatio } from './contrast'

const AA_NORMAL_TEXT = 4.5
const AA_NON_TEXT = 3

describe('WCAG contrast — semantic pairs', () => {
	it.each([
		[
			'foreground on background',
			semanticLight.foreground,
			semanticLight.background,
			AA_NORMAL_TEXT,
		],
		['mutedForeground on card', semanticLight.mutedForeground, semanticLight.card, AA_NORMAL_TEXT],
		[
			'mutedForeground on muted',
			semanticLight.mutedForeground,
			semanticLight.muted,
			AA_NORMAL_TEXT,
		],
		['primary on card', semanticLight.primary, semanticLight.card, AA_NORMAL_TEXT],
		[
			'primaryForeground on primary',
			semanticLight.primaryForeground,
			semanticLight.primary,
			AA_NORMAL_TEXT,
		],
		[
			'warningForeground on warning',
			semanticLight.warningForeground,
			semanticLight.warning,
			AA_NORMAL_TEXT,
		],
		[
			'secondaryForeground on secondary',
			semanticLight.secondaryForeground,
			semanticLight.secondary,
			AA_NORMAL_TEXT,
		],
		[
			'destructiveForeground on destructive',
			semanticLight.destructiveForeground,
			semanticLight.destructive,
			AA_NORMAL_TEXT,
		],
		// Fixes below — App Terrain-specific pairs authored as literal palette
		// steps rather than new semanticLight/cross-app tokens (apps/command has no
		// equivalent surface for these); see RestoredCacheNotice.tsx, the six auth
		// screens' `buttonDisabled` styles, and the `input` field borders,
		// for where each step is actually used.
		[
			'RestoredCacheNotice subtle text (warm 500) on card',
			warm[500],
			semanticLight.card,
			AA_NORMAL_TEXT,
		],
		[
			'disabled-button label (primaryForeground) on disabled background (warm 500)',
			semanticLight.primaryForeground,
			warm[500],
			AA_NORMAL_TEXT,
		],
		[
			'meaningful input-field border (warm 400) on background',
			warm[400],
			semanticLight.background,
			AA_NON_TEXT,
		],
	])('%s is at least %s:1', (_label, fg, bg, threshold) => {
		expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(threshold)
	})
})
