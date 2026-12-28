import { statusBadgeColors } from '@faufil/design-tokens'
import type { CSSProperties } from 'react'

import { cn } from '@/lib/utils'

// A status is drawn in the color its Organization picked, which can be too dark
// for the dark card or too light for the white one. `statusBadgeColors` gives, for each
// theme, the tint behind the label and a label of the same hue that reads at 4.5:1. Both
// themes ride along as CSS variables and `dark:` picks one, so no component needs to know
// the current theme.

/** A label on the tint of its status color: chip, pastille. */
export const STATUS_BADGE_CLASS =
	'bg-(--status-bg) text-(--status-fg) dark:bg-(--status-bg-dark) dark:text-(--status-fg-dark)'

const STATUS_TEXT_CLASS = 'text-(--status-fg) dark:text-(--status-fg-dark)'

// A badge with no color, or one that is not `#rgb` or `#rrggbb`: a neutral chip.
const STATUS_FALLBACK_CLASS = 'bg-muted text-foreground'

type ColorProps = { className: string; style: CSSProperties | undefined }

function toHex6(color: string | undefined): string | null {
	const value = color?.trim() ?? ''
	if (/^#[0-9a-f]{6}$/i.test(value)) return value
	const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(value)
	return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : null
}

function variables(hex: string): CSSProperties {
	const { light, dark } = statusBadgeColors(hex)
	return {
		'--status-bg': light.background,
		'--status-fg': light.text,
		'--status-bg-dark': dark.background,
		'--status-fg-dark': dark.text,
	} as CSSProperties
}

/** Props to spread on a label drawn on the tint of its status color, added to `base`. */
export function statusChip(color: string | undefined, base?: string): ColorProps {
	const hex = toHex6(color)
	if (!hex) return { className: cn(base, STATUS_FALLBACK_CLASS), style: undefined }
	return { className: cn(base, STATUS_BADGE_CLASS), style: variables(hex) }
}

/** Props to spread on text in its status color, without a tint. No color: `base` alone. */
export function statusText(color: string | undefined, base?: string): ColorProps {
	const hex = toHex6(color)
	if (!hex) return { className: cn(base), style: undefined }
	return { className: cn(base, STATUS_TEXT_CLASS), style: variables(hex) }
}
