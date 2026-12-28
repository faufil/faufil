// Reads a position typed by hand or heard on the radio. Without an imposed
// format every reader is tried; a text that can be read two ways returns both readings, and
// the interface asks which one is meant.
import type { GeoPoint } from '../geo'
import type { CoordinateFormat } from './coordinate-format'
import { fromLambert93 } from './lambert93'
import { isInLambert93Area } from './lambert93-area'
import { fromMgrs, fromUtm, isInLatitudeBand, isInUtmArea } from './utm'

export interface CoordinateReading extends GeoPoint {
	format: CoordinateFormat
}

export type ParsedCoordinates =
	| { ok: true; readings: CoordinateReading[] }
	| { ok: false; reason: 'empty' | 'unrecognized' | 'outOfRange' }

type Reader = (text: string) => CoordinateReading[] | 'outOfRange' | null

function normalize(text: string): string {
	return text
		.normalize('NFKC')
		.replace(/[−–—]/g, '-')
		.replace(/[′’‘´`]/g, "'")
		.replace(/[″“”]|''/g, '"')
		.replace(/º/g, '°')
		.replace(/\s+/g, ' ')
		.trim()
}

const NUMBER = String.raw`\d+(?:[.,]\d+)?`
const toNumber = (text: string) => Number(text.replace(',', '.'))

// ---- Angles: decimal degrees, degrees and minutes, degrees minutes seconds ----

const ANGLE_FORMATS: Record<number, CoordinateFormat> = {
	1: 'decimal',
	2: 'degreesMinutes',
	3: 'degreesMinutesSeconds',
}

interface AngleGroup {
	numbers: string[]
	letter: string | null
	negative: boolean
}

/** Splits into tokens: numbers, hemisphere letters, and separators between the two halves. */
function angleTokens(text: string): string[] | null {
	// A comma between two digits is a decimal comma; any other comma or a semicolon separates.
	const prepared = text.replace(/(\d),(\d)/g, '$1.$2').replace(/[,;/]/g, ' | ')
	const tokens = prepared.match(/-?\d+(?:\.\d+)?|[NSEOW]|\||[°'":]|\S/gi) ?? []
	const allowed = /^(-?\d+(\.\d+)?|[NSEOW]|\||[°'":])$/i
	return tokens.every((token) => allowed.test(token)) ? tokens : null
}

interface GroupingState {
	lettersFirst: boolean
	groups: AngleGroup[]
	current: AngleGroup
}

const emptyGroup = (): AngleGroup => ({ numbers: [], letter: null, negative: false })
const isHemisphere = (token: string) => /^[NSEOW]$/i.test(token)

function closeGroup(state: GroupingState): void {
	const { current } = state
	if (current.numbers.length > 0 || current.letter) state.groups.push(current)
	state.current = emptyGroup()
}

/** A hemisphere letter opens the group (letters first) or closes it (letters after). */
function addLetter(state: GroupingState, token: string): boolean {
	if (state.lettersFirst && (state.current.numbers.length > 0 || state.current.letter)) {
		closeGroup(state)
	}
	if (state.current.letter) return false
	state.current.letter = token.toUpperCase()
	if (!state.lettersFirst) closeGroup(state)
	return true
}

function addNumber(state: GroupingState, token: string): boolean {
	if (token.startsWith('-')) {
		// A minus sign starts a value: after numbers without a letter, it is the second one.
		const { current } = state
		if (current.numbers.length > 0 && (state.lettersFirst || current.letter)) return false
		if (current.numbers.length > 0) closeGroup(state)
		state.current.negative = true
	}
	state.current.numbers.push(token.replace('-', ''))
	return true
}

function angleGroups(tokens: string[]): AngleGroup[] | null {
	const state: GroupingState = {
		lettersFirst: isHemisphere(tokens[0] ?? ''),
		groups: [],
		current: emptyGroup(),
	}
	for (const token of tokens) {
		let ok = true
		if (isHemisphere(token)) ok = addLetter(state, token)
		else if (token === '|') closeGroup(state)
		else if (/^-?\d/.test(token)) ok = addNumber(state, token)
		if (!ok) return null
	}
	closeGroup(state)
	return state.groups
}

/** Two halves of equal length when nothing (letter, comma) marks where the first one ends. */
function splitEvenly(groups: AngleGroup[]): AngleGroup[] | null {
	if (groups.length === 2) return groups
	const [only] = groups
	if (groups.length !== 1 || !only || only.letter || only.numbers.length % 2 !== 0) return null
	const half = only.numbers.length / 2
	return [
		{ numbers: only.numbers.slice(0, half), letter: null, negative: only.negative },
		{ numbers: only.numbers.slice(half), letter: null, negative: false },
	]
}

function angleValue(group: AngleGroup): number | null {
	const parts = group.numbers.map(Number)
	if (parts.length < 1 || parts.length > 3 || parts.some((v) => !Number.isFinite(v))) return null
	// Only the last part may have decimals, and minutes and seconds stay under 60.
	if (group.numbers.slice(0, -1).some((n) => n.includes('.'))) return null
	if (parts.slice(1).some((v) => v >= 60)) return null
	const value = parts.reduce((sum, v, i) => sum + v / 60 ** i, 0)
	const southOrWest = group.letter === 'S' || group.letter === 'W' || group.letter === 'O'
	return group.negative || southOrWest ? -value : value
}

const isLatLetter = (letter: string | null) => letter === 'N' || letter === 'S'
const isLonLetter = (letter: string | null) => letter === 'E' || letter === 'W' || letter === 'O'

/** Latitude half first, longitude half second, as the letters say; null when they disagree. */
function orient(groups: AngleGroup[]): [AngleGroup, AngleGroup] | null {
	let [first, second] = groups as [AngleGroup, AngleGroup]
	if (first.numbers.length !== second.numbers.length) return null
	if ((first.negative && first.letter) || (second.negative && second.letter)) return null
	if (isLonLetter(first.letter) || isLatLetter(second.letter)) [first, second] = [second, first]
	if (isLonLetter(first.letter) || isLatLetter(second.letter)) return null
	return [first, second]
}

function readAngles(text: string): CoordinateReading[] | 'outOfRange' | null {
	const tokens = angleTokens(text)
	const groups = tokens ? splitEvenly(angleGroups(tokens) ?? []) : null
	const halves = groups ? orient(groups) : null
	if (!halves) return null
	const lat = angleValue(halves[0])
	const lon = angleValue(halves[1])
	const format = ANGLE_FORMATS[halves[0].numbers.length]
	if (lat === null || lon === null || !format) return null
	if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return 'outOfRange'
	return [{ lat, lon, format }]
}

// ---- UTM: zone, band or hemisphere letter, easting, northing ----

const UTM_PATTERN = new RegExp(
	String.raw`^(\d{1,2}) ?([C-HJ-NP-X])? (${NUMBER}) ?(?:m ?)?E?[ ,;]+(${NUMBER}) ?(?:m ?)?N?$`,
	'i',
)

function utmReading(
	zone: number,
	hemisphere: 'north' | 'south',
	easting: number,
	northing: number,
) {
	const { lat, lon } = fromUtm({ zone, hemisphere, easting, northing })
	return isInUtmArea(lat) ? { lat, lon, format: 'utm' as const } : null
}

function withinBand(reading: CoordinateReading | null, band: string): boolean {
	return !!reading && isInLatitudeBand(reading.lat, band)
}

/**
 * No letter: either hemisphere. `N`: north (band N is north too). `S`: band S, north of the
 * equator, or the southern hemisphere. Any other letter is a band, checked against the result.
 */
function utmReadings(
	letter: string | null,
	north: CoordinateReading | null,
	south: CoordinateReading | null,
): (CoordinateReading | null)[] {
	if (letter === null) return [north, south]
	if (letter === 'N') return [north]
	if (letter === 'S') return [withinBand(north, 'S') ? north : null, south]
	const reading = letter >= 'N' ? north : south
	return [withinBand(reading, letter) ? reading : null]
}

function readUtm(text: string): CoordinateReading[] | 'outOfRange' | null {
	const match = UTM_PATTERN.exec(text)
	if (!match) return null
	const zone = Number(match[1])
	const letter = match[2]?.toUpperCase() ?? null
	const easting = toNumber(match[3] ?? '')
	const northing = toNumber(match[4] ?? '')
	if (zone < 1 || zone > 60) return null
	if (easting < 100_000 || easting > 900_000 || northing < 0 || northing > 10_000_000)
		return 'outOfRange'
	const readings = utmReadings(
		letter,
		utmReading(zone, 'north', easting, northing),
		utmReading(zone, 'south', easting, northing),
	)
	const found = readings.filter((r): r is CoordinateReading => r !== null)
	return found.length > 0 ? found : 'outOfRange'
}

// ---- MGRS: zone, band, 100 km square, 2 to 10 digits ----

const MGRS_PATTERN = /^(\d{1,2}) ?([C-HJ-NP-X]) ?([A-HJ-NP-Z][A-HJ-NP-V]) ?(\d*) ?(\d*)$/i

function readMgrs(text: string): CoordinateReading[] | 'outOfRange' | null {
	const match = MGRS_PATTERN.exec(text)
	if (!match) return null
	const digits = (match[4] ?? '') + (match[5] ?? '')
	const split = match[5] ? (match[4] ?? '').length : digits.length / 2
	if (digits.length % 2 !== 0 || digits.length > 10 || split !== digits.length / 2) return null
	const precision = 10 ** (5 - split)
	const point = fromMgrs(
		{
			zone: Number(match[1]),
			band: (match[2] ?? '').toUpperCase(),
			square: (match[3] ?? '').toUpperCase(),
			easting: split === 0 ? 0 : Number(digits.slice(0, split)) * precision,
			northing: split === 0 ? 0 : Number(digits.slice(split)) * precision,
		},
		precision,
	)
	return point ? [{ ...point, format: 'mgrs' }] : 'outOfRange'
}

// ---- Lambert 93: X then Y, in metres; spaces may group the thousands ----

const LAMBERT_PATTERN =
	/^(?:X ?[=:]? ?)?([\d ]+(?:[.,]\d+)?) ?(?:m)? ?(?:[,;]|(?= Y)) ?(?:Y ?[=:]? ?)?([\d ]+(?:[.,]\d+)?) ?(?:m)?$/i
const LAMBERT_SPACED = /^(?:X ?)?(\d{5,7}(?:[.,]\d+)?) (?:Y ?)?(\d{7}(?:[.,]\d+)?)(?: ?m)?$/i

function readLambert93(text: string): CoordinateReading[] | 'outOfRange' | null {
	const match = LAMBERT_PATTERN.exec(text) ?? LAMBERT_SPACED.exec(text)
	if (!match) return null
	const x = toNumber((match[1] ?? '').replace(/ /g, ''))
	const y = toNumber((match[2] ?? '').replace(/ /g, ''))
	if (!(y >= 6_000_000 && y <= 7_200_000 && x >= 0 && x <= 1_300_000)) return null
	const { lat, lon } = fromLambert93(x, y)
	return isInLambert93Area(lat, lon) ? [{ lat, lon, format: 'lambert93' }] : 'outOfRange'
}

const READERS: Record<CoordinateFormat, Reader> = {
	decimal: (text) => onlyFormat(readAngles(text), 'decimal'),
	degreesMinutes: (text) => onlyFormat(readAngles(text), 'degreesMinutes'),
	degreesMinutesSeconds: (text) => onlyFormat(readAngles(text), 'degreesMinutesSeconds'),
	utm: readUtm,
	mgrs: readMgrs,
	lambert93: readLambert93,
}

function onlyFormat(result: ReturnType<Reader>, format: CoordinateFormat): ReturnType<Reader> {
	if (!Array.isArray(result)) return result
	return result.every((reading) => reading.format === format) ? result : null
}

/**
 * Reads coordinates in any of the six formats, or only in `format` when it is given.
 * Accepts a decimal comma or point, N/S/E/O/W before or after the numbers, several spaces
 * and missing symbols (« 45 46 12 N 5 20 10 E »).
 */
export function parseCoordinates(text: string, format?: CoordinateFormat): ParsedCoordinates {
	const normalized = normalize(text)
	if (normalized === '') return { ok: false, reason: 'empty' }
	const readers = format ? [READERS[format]] : [readAngles, readUtm, readMgrs, readLambert93]
	const readings: CoordinateReading[] = []
	let outOfRange = false
	for (const read of readers) {
		const result = read(normalized)
		if (result === 'outOfRange') outOfRange = true
		else if (result) readings.push(...result)
	}
	if (readings.length > 0) return { ok: true, readings }
	return { ok: false, reason: outOfRange ? 'outOfRange' : 'unrecognized' }
}
