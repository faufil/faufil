import { type OperationPerimeter, operationPerimeterSchema, perimeterSizeKm } from '@faufil/domain'

// The Périmètre being edited in Paramètres › Zone et itinéraires, as the four
// coordinate fields hold it. The map and the « Coordonnées » fields both write here; only
// « Enregistrer » sends it.
export interface PerimeterDraft {
	west: string
	south: string
	east: string
	north: string
}

export const EMPTY_PERIMETER_DRAFT: PerimeterDraft = { west: '', south: '', east: '', north: '' }

// 5 decimals is about one metre: enough for a frame dragged on a map, short enough to read.
const DRAFT_DECIMALS = 5

export function roundPerimeter(perimeter: OperationPerimeter): OperationPerimeter {
	const round = (value: number) => Number(value.toFixed(DRAFT_DECIMALS))
	return {
		west: round(perimeter.west),
		south: round(perimeter.south),
		east: round(perimeter.east),
		north: round(perimeter.north),
	}
}

export function toPerimeterDraft(perimeter: OperationPerimeter | null | undefined): PerimeterDraft {
	if (!perimeter) return EMPTY_PERIMETER_DRAFT
	return {
		west: String(perimeter.west),
		south: String(perimeter.south),
		east: String(perimeter.east),
		north: String(perimeter.north),
	}
}

export function sameDraft(a: PerimeterDraft, b: PerimeterDraft): boolean {
	return a.west === b.west && a.south === b.south && a.east === b.east && a.north === b.north
}

export function samePerimeter(
	a: OperationPerimeter | null | undefined,
	b: OperationPerimeter | null | undefined,
): boolean {
	if (!a || !b) return !a && !b
	return a.west === b.west && a.south === b.south && a.east === b.east && a.north === b.north
}

// Why a draft can't be saved, one reason at a time, in the order a person fixes them.
export type PerimeterDraftError =
	| 'incomplete'
	| 'outOfRange'
	| 'westEast'
	| 'southNorth'
	| 'tooLarge'

export type ParsedPerimeterDraft =
	| { kind: 'empty' }
	| { kind: 'valid'; perimeter: OperationPerimeter }
	| { kind: 'invalid'; error: PerimeterDraftError }

function parseNumber(text: string): number | null {
	if (text.trim() === '') return null
	const value = Number(text)
	return Number.isFinite(value) ? value : null
}

// The same rules as the server (operationPerimeterSchema), with the reason named so the
// field can say it instead of a generic "invalid rectangle".
export function parsePerimeterDraft(draft: PerimeterDraft): ParsedPerimeterDraft {
	const texts = [draft.west, draft.south, draft.east, draft.north]
	if (texts.every((text) => text.trim() === '')) return { kind: 'empty' }
	const [west, south, east, north] = texts.map(parseNumber)
	if (west === null || south === null || east === null || north === null) {
		return { kind: 'invalid', error: 'incomplete' }
	}
	const lonOk = (value: number) => value >= -180 && value <= 180
	const latOk = (value: number) => value >= -90 && value <= 90
	if (!lonOk(west) || !lonOk(east) || !latOk(south) || !latOk(north)) {
		return { kind: 'invalid', error: 'outOfRange' }
	}
	if (west >= east) return { kind: 'invalid', error: 'westEast' }
	if (south >= north) return { kind: 'invalid', error: 'southNorth' }
	const result = operationPerimeterSchema.safeParse({ west, south, east, north })
	if (!result.success) return { kind: 'invalid', error: 'tooLarge' }
	return { kind: 'valid', perimeter: result.data }
}

// "13 × 12 km", one decimal under 10 km (`perimeterSizeKm` already rounds).
export function formatPerimeterSize(perimeter: OperationPerimeter, locale: string): string {
	const { width, height } = perimeterSizeKm(perimeter)
	const km = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
	return `${km.format(width)} × ${km.format(height)} km`
}

// « Proposer un cadre » with no Moyen or POI to frame: the middle of what the map shows,
// leaving `margin` of each side out so the four handles are on screen.
export function insetPerimeter(view: OperationPerimeter, margin = 0.2): OperationPerimeter {
	const lon = (view.east - view.west) * margin
	const lat = (view.north - view.south) * margin
	return roundPerimeter({
		west: view.west + lon,
		south: view.south + lat,
		east: view.east - lon,
		north: view.north - lat,
	})
}
