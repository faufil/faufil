import {
	type BetweenAsset,
	type BetweenLink,
	type BetweenMode,
	type TravelMatrix,
	linksFrom,
} from './between-assets-model'

// « Ouvrir le tableau » in « Entre moyens », without React: one row and one
// column per Moyen, « De ↓ vers → », each case tinted by its value, and the text « Copier »
// puts in the clipboard.

// `link` is `null` on the diagonal: a Moyen toward itself.
export type TableCell = { to: BetweenAsset; link: BetweenLink | null; tint: TintStep }
export type TableRow = { from: BetweenAsset; cells: TableCell[] }

// 0: no tint (the largest values, no value). 3: the greenest, the smallest values.
export type TintStep = 0 | 1 | 2 | 3
export const TINT_STEPS = 3

function okValue(link: BetweenLink | null): number | null {
	return link?.state === 'ok' && link.value != null ? link.value : null
}

// The smaller the value against the others of the table, the greener.
export function tintStep(value: number | null, min: number, max: number): TintStep {
	if (value == null) return 0
	const ratio = max > min ? 1 - (value - min) / (max - min) : 1
	return Math.round(ratio * TINT_STEPS) as TintStep
}

export function betweenTable(
	mode: BetweenMode,
	assets: BetweenAsset[],
	matrix: TravelMatrix | null,
): TableRow[] {
	const rows = assets.map((from) => {
		const links = new Map(linksFrom(mode, assets, matrix, from.id).map((l) => [l.to.id, l]))
		return { from, links: assets.map((to) => links.get(to.id) ?? null) }
	})
	const values = rows.flatMap(({ links }) => links.map(okValue)).filter((v) => v != null)
	const [min, max] = [Math.min(...values), Math.max(...values)]
	return rows.map(({ from, links }) => ({
		from,
		cells: links.map((link, index) => ({
			to: assets[index] as BetweenAsset,
			link,
			tint: tintStep(okValue(link), min, max),
		})),
	}))
}

// A name never breaks the spreadsheet's columns or rows.
const cellText = (text: string) => text.replace(/[\t\r\n]+/g, ' ')

// What « Copier » puts in the clipboard: tab-separated, to paste in a spreadsheet. Minutes in
// travel time, metres as the crow flies, nothing where there is no value.
export function tableCopyText(rows: TableRow[], mode: BetweenMode, corner: string): string {
	const header = [corner, ...rows.map(({ from }) => from.name)]
	const lines = rows.map(({ from, cells }) => [
		from.name,
		...cells.map(({ link }) => {
			const value = okValue(link)
			if (value == null) return ''
			return String(Math.round(mode === 'travel' ? value / 60 : value))
		}),
	])
	return [header, ...lines].map((line) => line.map(cellText).join('\t')).join('\n')
}
