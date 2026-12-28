import { ICON_NAMES, type IconName } from './icon'
import { ICON_POINT_RADIUS, type IconRule, MIN_ICON_RADIUS } from './layer-point-icon'
import { objectPointRadius } from './layer-point-radius'
import type { SizeRule } from './layer-point-size'
import { matchClass } from './layer-style-classes'

const KNOWN_ICONS: ReadonlySet<string> = new Set(ICON_NAMES)

// An icon this build draws, or null (an icon since removed from the catalog).
export function knownIcon(name: string | null | undefined): IconName | null {
	return name && KNOWN_ICONS.has(name) ? (name as IconName) : null
}

// The icon an Objet's point takes under `rule`: none for « Aucune », a
// value without an icon, or no value at all (« Sans valeur »).
export function objectPointIcon(
	rule: IconRule,
	properties: Record<string, string>,
): IconName | null {
	if (rule.mode === 'none') return null
	if (rule.mode === 'fixed') return knownIcon(rule.icon)
	const match = matchClass(rule, properties)
	if (match === 'none') return null
	return knownIcon(match === 'other' ? rule.other : rule.classes[match]?.icon)
}

// How an Objet's point is drawn: a disc of `radius` (null = the fixed square)
// with `icon` inside (null = none). A point with an icon is at least a disc
// of ICON_POINT_RADIUS when its size is fixed; sized by an attribute, it keeps
// its radius and drops the icon when too small to read it.
export function objectPointMarker(
	rules: { size: SizeRule; icon: IconRule },
	properties: Record<string, string>,
): { radius: number | null; icon: IconName | null } {
	const radius = objectPointRadius(rules.size, properties)
	const icon = objectPointIcon(rules.icon, properties)
	if (icon === null) return { radius, icon: null }
	const shown = radius ?? ICON_POINT_RADIUS
	return { radius: shown, icon: shown >= MIN_ICON_RADIUS ? icon : null }
}
