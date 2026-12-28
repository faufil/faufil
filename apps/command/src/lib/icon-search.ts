// The App PC icon picker's search and theme grouping. Pure: the picker passes
// the translated name and synonyms of each icon, so the search follows the interface
// language.
import { ICON_NAMES, ICON_THEME, ICON_THEMES, type IconName, type IconTheme } from '@faufil/domain'

import { normalizeSearch } from '@/lib/moyen-filter'

export interface IconText {
	label: (name: IconName) => string
	// Comma-separated synonyms.
	keywords: (name: IconName) => string
}

// Icons whose name or a synonym contains the query, ignoring case and accents. Name
// matches come first, each part in ICON_NAMES order.
export function searchIcons(query: string, text: IconText): IconName[] {
	const needle = normalizeSearch(query)
	if (needle === '') return [...ICON_NAMES]
	const byName = ICON_NAMES.filter((name) => normalizeSearch(text.label(name)).includes(needle))
	const bySynonym = ICON_NAMES.filter(
		(name) => !byName.includes(name) && normalizeSearch(text.keywords(name)).includes(needle),
	)
	return [...byName, ...bySynonym]
}

export interface IconGroup {
	theme: IconTheme
	icons: IconName[]
}

export function groupIconsByTheme(): IconGroup[] {
	return ICON_THEMES.map((theme) => ({
		theme,
		icons: ICON_NAMES.filter((name) => ICON_THEME[name] === theme),
	}))
}

export interface GridPosition {
	section: number
	index: number
}

type Sections = readonly (readonly unknown[])[]

// Arrow-key move in a picker laid out as sections of `columns`-wide rows. Up and down
// keep the column, crossing into the previous or next section; null means "leave the
// grid upward" (back to the search field). Other keys and edges keep the position.
export function moveInSections(
	sections: Sections,
	from: GridPosition,
	key: string,
	columns: number,
): GridPosition | null {
	const flat = sections.flatMap((items, section) => items.map((_, index) => ({ section, index })))
	const at = flat.findIndex((p) => p.section === from.section && p.index === from.index)
	if (key === 'ArrowRight') return flat[at + 1] ?? from
	if (key === 'ArrowLeft') return flat[at - 1] ?? from
	if (key === 'ArrowDown') return moveDown(sections, from, columns)
	if (key === 'ArrowUp') return moveUp(sections, from, columns)
	return from
}

function lastRowStart(length: number, columns: number): number {
	return Math.floor((length - 1) / columns) * columns
}

function moveDown(sections: Sections, from: GridPosition, columns: number): GridPosition {
	const length = sections[from.section]?.length ?? 0
	if (from.index + columns < length) return { section: from.section, index: from.index + columns }
	if (from.index < lastRowStart(length, columns))
		return { section: from.section, index: length - 1 }
	const next = sections.findIndex((items, s) => s > from.section && items.length > 0)
	if (next === -1) return from
	const nextLength = sections[next]?.length ?? 0
	return { section: next, index: Math.min(from.index % columns, nextLength - 1) }
}

function moveUp(sections: Sections, from: GridPosition, columns: number): GridPosition | null {
	if (from.index >= columns) return { section: from.section, index: from.index - columns }
	const previous = sections
		.map((items, s) => (s < from.section && items.length > 0 ? s : -1))
		.reduce((last, s) => Math.max(last, s), -1)
	if (previous === -1) return null
	const length = sections[previous]?.length ?? 0
	return {
		section: previous,
		index: Math.min(lastRowStart(length, columns) + from.index, length - 1),
	}
}
