// Which bottom-bar tab a workspace address belongs to, and how its panel
// sits over the map on a phone. Pure, so the layout and its tests read the same table.

export const PHONE_BAR_TABS = ['equipes', 'poi', 'messages', 'journal', 'plus'] as const
export type PhoneBarTab = (typeof PHONE_BAR_TABS)[number]

/** `sheet`: over the map, at three heights. `full`: the whole screen, the map behind. */
export type PhoneFrame = 'sheet' | 'full' | 'none'

const SHEET_TABS = new Set(['equipes', 'poi', 'routing', 'calques'])
const FULL_TABS = new Set(['messages', 'files', 'journal', 'plus'])

/** The workspace tab of `/operations/<id>/<tab>[/…]`, or undefined outside one. */
export function workspaceSegment(pathname: string): string | undefined {
	const parts = pathname.split('/').filter(Boolean)
	return parts[0] === 'operations' ? parts[2] : undefined
}

/** Routage, Calques, Fichiers, Rejeu and Paramètres are reached from « Plus ». */
export function phoneBarTab(pathname: string): PhoneBarTab {
	const segment = workspaceSegment(pathname)
	return (PHONE_BAR_TABS as readonly string[]).includes(segment ?? '')
		? (segment as PhoneBarTab)
		: 'plus'
}

/** The Rejeu shows the map alone, with its scrubber. */
export function phoneFrame(segment: string | undefined): PhoneFrame {
	if (segment && SHEET_TABS.has(segment)) return 'sheet'
	if (segment && FULL_TABS.has(segment)) return 'full'
	return 'none'
}
