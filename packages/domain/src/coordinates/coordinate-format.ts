// Writes a position in the six formats a person can read out on the radio or
// type from a map. `parseCoordinates` reads back everything written here.
import { toLambert93 } from './lambert93'
import { isInLambert93Area } from './lambert93-area'
import { isInUtmArea, latitudeBandOf, toMgrs, toUtm } from './utm'

export const COORDINATE_FORMATS = [
	'decimal',
	'degreesMinutes',
	'degreesMinutesSeconds',
	'utm',
	'mgrs',
	'lambert93',
] as const
export type CoordinateFormat = (typeof COORDINATE_FORMATS)[number]

export interface FormatCoordinatesOptions {
	/** Letter for West: `W` (default) or the French `O`. */
	westLetter?: 'W' | 'O'
}

export type FormattedCoordinates = { ok: true; text: string } | { ok: false; reason: 'outOfArea' }

function sexagesimal(value: number, parts: 2 | 3): string {
	const abs = Math.abs(value)
	if (parts === 2) {
		// Minutes to 3 decimals (under 2 m), rounded in thousandths so 59.9996 never prints as 60.
		const thousandths = Math.round(abs * 60_000)
		const d = Math.floor(thousandths / 60_000)
		return `${d}° ${((thousandths % 60_000) / 1000).toFixed(3)}'`
	}
	const tenths = Math.round(abs * 36_000)
	const d = Math.floor(tenths / 36_000)
	const m = Math.floor((tenths % 36_000) / 600)
	return `${d}° ${m}' ${((tenths % 600) / 10).toFixed(1)}"`
}

function angles(lat: number, lon: number, parts: 2 | 3, west: string): string {
	const ns = lat < 0 ? 'S' : 'N'
	const ew = lon < 0 ? west : 'E'
	return `${sexagesimal(lat, parts)} ${ns}, ${sexagesimal(lon, parts)} ${ew}`
}

const pad5 = (value: number) => String(Math.floor(value)).padStart(5, '0')

export function formatCoordinates(
	lat: number,
	lon: number,
	format: CoordinateFormat,
	options: FormatCoordinatesOptions = {},
): FormattedCoordinates {
	const west = options.westLetter ?? 'W'
	switch (format) {
		case 'decimal':
			return { ok: true, text: `${lat.toFixed(5)}, ${lon.toFixed(5)}` }
		case 'degreesMinutes':
			return { ok: true, text: angles(lat, lon, 2, west) }
		case 'degreesMinutesSeconds':
			return { ok: true, text: angles(lat, lon, 3, west) }
		case 'utm': {
			if (!isInUtmArea(lat)) return { ok: false, reason: 'outOfArea' }
			const utm = toUtm(lat, lon)
			const text = `${utm.zone}${latitudeBandOf(lat)} ${Math.round(utm.easting)} ${Math.round(utm.northing)}`
			return { ok: true, text }
		}
		case 'mgrs': {
			if (!isInUtmArea(lat)) return { ok: false, reason: 'outOfArea' }
			const mgrs = toMgrs(lat, lon)
			const text = `${mgrs.zone}${mgrs.band} ${mgrs.square} ${pad5(mgrs.easting)} ${pad5(mgrs.northing)}`
			return { ok: true, text }
		}
		case 'lambert93': {
			if (!isInLambert93Area(lat, lon)) return { ok: false, reason: 'outOfArea' }
			const { x, y } = toLambert93(lat, lon)
			return { ok: true, text: `X ${Math.round(x)}, Y ${Math.round(y)}` }
		}
	}
}
