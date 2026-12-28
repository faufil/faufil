// (« Bibliothèque de conversion de coordonnées » écartée): UTM and MGRS on
// WGS84, written from the published formulas. Transverse Mercator by Krüger's series to the
// 6th order in n (Karney 2011, « Transverse Mercator with an accuracy of a few nanometers »),
// accurate to well under a millimetre within a zone and a few degrees beyond its edge.

import type { GeoPoint } from '../geo'
import { toDegrees, toRadians, wrapLongitude } from './angles'

const A = 6_378_137
const F = 1 / 298.257223563
const K0 = 0.9996
const FALSE_EASTING = 500_000
const FALSE_NORTHING_SOUTH = 10_000_000
const E = Math.sqrt(F * (2 - F))
const N = F / (2 - F)
const RECTIFYING_RADIUS = (A / (1 + N)) * (1 + N ** 2 / 4 + N ** 4 / 64 + N ** 6 / 256)

const ALPHA = [
	N / 2 -
		(2 * N ** 2) / 3 +
		(5 * N ** 3) / 16 +
		(41 * N ** 4) / 180 -
		(127 * N ** 5) / 288 +
		(7891 * N ** 6) / 37800,
	(13 * N ** 2) / 48 -
		(3 * N ** 3) / 5 +
		(557 * N ** 4) / 1440 +
		(281 * N ** 5) / 630 -
		(1983433 * N ** 6) / 1935360,
	(61 * N ** 3) / 240 -
		(103 * N ** 4) / 140 +
		(15061 * N ** 5) / 26880 +
		(167603 * N ** 6) / 181440,
	(49561 * N ** 4) / 161280 - (179 * N ** 5) / 168 + (6601661 * N ** 6) / 7257600,
	(34729 * N ** 5) / 80640 - (3418889 * N ** 6) / 1995840,
	(212378941 * N ** 6) / 319334400,
]
const BETA = [
	N / 2 -
		(2 * N ** 2) / 3 +
		(37 * N ** 3) / 96 -
		N ** 4 / 360 -
		(81 * N ** 5) / 512 +
		(96199 * N ** 6) / 604800,
	N ** 2 / 48 +
		N ** 3 / 15 -
		(437 * N ** 4) / 1440 +
		(46 * N ** 5) / 105 -
		(1118711 * N ** 6) / 3870720,
	(17 * N ** 3) / 480 - (37 * N ** 4) / 840 - (209 * N ** 5) / 4480 + (5569 * N ** 6) / 90720,
	(4397 * N ** 4) / 161280 - (11 * N ** 5) / 504 - (830251 * N ** 6) / 7257600,
	(4583 * N ** 5) / 161280 - (108847 * N ** 6) / 3991680,
	(20648693 * N ** 6) / 638668800,
]

export type Hemisphere = 'north' | 'south'

export interface UtmPoint {
	zone: number
	hemisphere: Hemisphere
	easting: number
	northing: number
}

/** UTM covers 80° S to 84° N; beyond, the poles use UPS, which Faufil does not offer. */
export function isInUtmArea(lat: number): boolean {
	return lat >= -80 && lat <= 84
}

/** The standard zone, with the Norway and Svalbard exceptions. */
export function utmZoneOf(lat: number, lon: number): number {
	const normalized = wrapLongitude(lon)
	let zone = Math.min(60, Math.floor((normalized + 180) / 6) + 1)
	if (lat >= 56 && lat < 64 && normalized >= 3 && normalized < 12) zone = 32
	if (lat >= 72) {
		if (normalized >= 0 && normalized < 9) zone = 31
		else if (normalized >= 9 && normalized < 21) zone = 33
		else if (normalized >= 21 && normalized < 33) zone = 35
		else if (normalized >= 33 && normalized < 42) zone = 37
	}
	return zone
}

const centralMeridian = (zone: number) => (zone - 1) * 6 - 180 + 3

/** Geographic to UTM. `zone` forces a zone (a point just across the edge of the next one). */
export function toUtm(lat: number, lon: number, zone = utmZoneOf(lat, lon)): UtmPoint {
	const φ = toRadians(lat)
	const λ = toRadians(lon - centralMeridian(zone))
	const τ = Math.tan(φ)
	const σ = Math.sinh(E * Math.atanh((E * τ) / Math.sqrt(1 + τ * τ)))
	const τp = τ * Math.sqrt(1 + σ * σ) - σ * Math.sqrt(1 + τ * τ)
	const ξp = Math.atan2(τp, Math.cos(λ))
	const ηp = Math.asinh(Math.sin(λ) / Math.sqrt(τp * τp + Math.cos(λ) ** 2))
	let ξ = ξp
	let η = ηp
	ALPHA.forEach((α, i) => {
		const j = 2 * (i + 1)
		ξ += α * Math.sin(j * ξp) * Math.cosh(j * ηp)
		η += α * Math.cos(j * ξp) * Math.sinh(j * ηp)
	})
	const hemisphere: Hemisphere = lat < 0 ? 'south' : 'north'
	return {
		zone,
		hemisphere,
		easting: FALSE_EASTING + K0 * RECTIFYING_RADIUS * η,
		northing: K0 * RECTIFYING_RADIUS * ξ + (hemisphere === 'south' ? FALSE_NORTHING_SOUTH : 0),
	}
}

function latitudeOfConformal(τp: number): number {
	let τ = τp
	for (let i = 0; i < 10; i++) {
		const σ = Math.sinh(E * Math.atanh((E * τ) / Math.sqrt(1 + τ * τ)))
		const τi = τ * Math.sqrt(1 + σ * σ) - σ * Math.sqrt(1 + τ * τ)
		const δ =
			((τp - τi) / Math.sqrt(1 + τi * τi)) *
			((1 + (1 - E * E) * τ * τ) / ((1 - E * E) * Math.sqrt(1 + τ * τ)))
		τ += δ
		if (Math.abs(δ) < 1e-12) break
	}
	return toDegrees(Math.atan(τ))
}

export function fromUtm({ zone, hemisphere, easting, northing }: UtmPoint): GeoPoint {
	const ξ =
		(northing - (hemisphere === 'south' ? FALSE_NORTHING_SOUTH : 0)) / (K0 * RECTIFYING_RADIUS)
	const η = (easting - FALSE_EASTING) / (K0 * RECTIFYING_RADIUS)
	let ξp = ξ
	let ηp = η
	BETA.forEach((β, i) => {
		const j = 2 * (i + 1)
		ξp -= β * Math.sin(j * ξ) * Math.cosh(j * η)
		ηp -= β * Math.cos(j * ξ) * Math.sinh(j * η)
	})
	const τp = Math.sin(ξp) / Math.sqrt(Math.sinh(ηp) ** 2 + Math.cos(ξp) ** 2)
	const lon = centralMeridian(zone) + toDegrees(Math.atan2(Math.sinh(ηp), Math.cos(ξp)))
	return { lat: latitudeOfConformal(τp), lon: wrapLongitude(lon) }
}

// MGRS: latitude band, then the 100 km square (column, row), then the digits, truncated.
const BANDS = 'CDEFGHJKLMNPQRSTUVWX'
const COLUMNS = ['STUVWXYZ', 'ABCDEFGH', 'JKLMNPQR']
const ROWS = 'ABCDEFGHJKLMNPQRSTUV'

export function latitudeBandOf(lat: number): string {
	return BANDS[Math.min(19, Math.floor((lat + 80) / 8))] ?? 'X'
}

/** Southern edge of a band, in degrees. Band X is 12° high (72° N to 84° N). */
export function latitudeBandRange(band: string): { south: number; north: number } | null {
	const index = BANDS.indexOf(band.toUpperCase())
	if (index < 0) return null
	return { south: -80 + index * 8, north: index === 19 ? 84 : -72 + index * 8 }
}

/** In the band, with half a degree of margin: UTM lets a square run over the band edge. */
export function isInLatitudeBand(lat: number, band: string): boolean {
	const range = latitudeBandRange(band)
	return !!range && lat >= range.south - 0.5 && lat <= range.north + 0.5
}

export interface MgrsPoint {
	zone: number
	band: string
	square: string
	/** Metres within the 100 km square, truncated to the precision. */
	easting: number
	northing: number
}

export function toMgrs(lat: number, lon: number): MgrsPoint {
	const utm = toUtm(lat, lon)
	const column = COLUMNS[utm.zone % 3]?.[Math.floor(utm.easting / 100_000) - 1] ?? '?'
	const rowIndex = (Math.floor(utm.northing / 100_000) + (utm.zone % 2 === 0 ? 5 : 0)) % 20
	return {
		zone: utm.zone,
		band: latitudeBandOf(lat),
		square: column + (ROWS[rowIndex] ?? '?'),
		easting: Math.floor(utm.easting % 100_000),
		northing: Math.floor(utm.northing % 100_000),
	}
}

/**
 * MGRS to geographic. `precision` is the size of the given square in metres (1 for 5+5
 * digits): the result is its centre. Null when the letters do not fit the zone or band.
 */
export function fromMgrs(point: MgrsPoint, precision = 1): GeoPoint | null {
	const band = latitudeBandRange(point.band)
	const columnIndex = COLUMNS[point.zone % 3]?.indexOf(point.square[0]?.toUpperCase() ?? '') ?? -1
	const rowIndex = ROWS.indexOf(point.square[1]?.toUpperCase() ?? '')
	if (!band || columnIndex < 0 || rowIndex < 0 || point.zone < 1 || point.zone > 60) return null
	const hemisphere: Hemisphere = band.south < 0 ? 'south' : 'north'
	const easting = (columnIndex + 1) * 100_000 + point.easting + precision / 2
	const rowNorthing = ((rowIndex - (point.zone % 2 === 0 ? 5 : 0) + 20) % 20) * 100_000
	// The row letters repeat every 2000 km: take the repeat that lands in the band.
	const bandBottom = toUtm(band.south, centralMeridian(point.zone), point.zone).northing - 200_000
	let northing = rowNorthing + point.northing + precision / 2
	while (northing < bandBottom) northing += 2_000_000
	const result = fromUtm({ zone: point.zone, hemisphere, easting, northing })
	return isInLatitudeBand(result.lat, point.band) ? result : null
}
