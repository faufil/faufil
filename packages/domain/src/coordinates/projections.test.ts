import { describe, expect, it } from 'vitest'
import { parseCoordinates } from './coordinate-parse'
import { fromLambert93, toLambert93 } from './lambert93'
import { isInLambert93Area } from './lambert93-area'
import { fromMgrs, fromUtm, toMgrs, toUtm, utmZoneOf } from './utm'

const dms = (d: number, m: number, s: number, sign = 1) => sign * (d + m / 60 + s / 3600)
// One metre in degrees of latitude, a little less than in longitude at these latitudes.
const ONE_METRE_DEG = 1 / 111_000

// IGN, RGP station sheets (rgp.ign.fr/STATIONS, « Coordonnées »), read 2026-12-26.
const IGN_STATIONS = [
	['AJAC Ajaccio', dms(41, 55, 38.83646), dms(8, 45, 45.39912), 1178591.454, 6109334.931],
	['SMNE Marne-la-Vallée', dms(48, 50, 39.99029), dms(2, 25, 30.06507), 657801.953, 6860641.997],
	['LILL Lille', dms(50, 36, 46.26071), dms(3, 8, 18.36108), 709814.694, 7057321.9],
	['MARS Marseille', dms(43, 16, 43.56068), dms(5, 21, 13.62144), 891149.095, 6245025.923],
	['BRST Brest', dms(48, 22, 49.76649), dms(4, 29, 47.7516, -1), 145754.918, 6835239.469],
	['STJ9 Strasbourg', dms(48, 37, 17.9724), dms(7, 41, 1.73071), 1045016.016, 6845954.361],
	['TLSE Toulouse', dms(43, 33, 38.49045), dms(1, 28, 51.19365), 577226.111, 6274695.047],
] as const

describe('Lambert 93 (IGN reference stations)', () => {
	it.each(IGN_STATIONS)('%s', (_name, lat, lon, x, y) => {
		const projected = toLambert93(lat, lon)
		expect(Math.abs(projected.x - x)).toBeLessThan(1)
		expect(Math.abs(projected.y - y)).toBeLessThan(1)
		const back = fromLambert93(x, y)
		expect(Math.abs(back.lat - lat)).toBeLessThan(ONE_METRE_DEG)
		expect(Math.abs(back.lon - lon)).toBeLessThan(ONE_METRE_DEG * 1.5)
		expect(isInLambert93Area(lat, lon)).toBe(true)
	})

	it.each([
		['Menton', 43.775, 7.497],
		['Hendaye', 43.359, -1.774],
		['Givet', 50.138, 4.825],
		['Wissembourg', 49.037, 7.946],
		['Calais', 50.951, 1.858],
		['Ouessant', 48.458, -5.09],
		['Chamonix', 45.924, 6.869],
		['Bonifacio', 41.387, 9.159],
		['Perpignan', 42.699, 2.895],
	])('covers %s', (_name, lat, lon) => {
		expect(isInLambert93Area(lat, lon)).toBe(true)
	})

	it.each([
		['London', 51.507, -0.128],
		['Dover', 51.128, 1.313],
		['Brussels', 50.85, 4.352],
		['Tournai', 50.606, 3.389],
		['Bouillon', 49.794, 5.068],
		['Luxembourg', 49.611, 6.13],
		['Karlsruhe', 49.007, 8.404],
		['Freiburg', 47.999, 7.842],
		['Geneva', 46.204, 6.143],
		['Lausanne', 46.52, 6.633],
		['Turin', 45.07, 7.687],
		['Andorra la Vella', 42.507, 1.522],
		['Barcelona', 41.385, 2.173],
		['San Sebastián', 43.318, -1.981],
		['Saint Helier, Jersey', 49.186, -2.106],
		['Olbia, Sardinia', 40.923, 9.498],
		['Réunion', -21.115, 55.536],
	])('leaves out %s', (_name, lat, lon) => {
		expect(isInLambert93Area(lat, lon)).toBe(false)
	})
})

// GeographicLib GeoConvert manual, Wikipedia (UTM article) and the test suite of Chris
// Veness's geodesy library, read 2026-12-26.
const UTM_POINTS = [
	['GeoConvert, 1° S 3° E', -1, 3, 31, 'south', 500000, 9889470],
	['Veness, (0, 0), zone edge', 0, 0, 31, 'north', 166021.443081, 0],
	['Veness, (1, 1)', 1, 1, 31, 'north', 277438.26352, 110597.97252],
	['Veness, (-1, -1)', -1, -1, 30, 'south', 722561.73648, 9889402.02748],
	['Veness, Sydney Opera House', -33.857, 151.215, 56, 'south', 334873.199, 6252266.092],
	['Veness, Christ the Redeemer', -22.9519, -43.2106, 23, 'south', 683466.254, 7460687.433],
	['Veness, Eiffel Tower', 48.8583, 2.2945, 31, 'north', 448251.898, 5411943.794],
	['Veness, Bergen (Norway zone)', 60.39135, 5.3249, 32, 'north', 297508.41, 6700645.3],
	['Wikipedia, CN Tower', 43.6425667, -79.387139, 17, 'north', 630084, 4833438],
] as const

describe('UTM (published points)', () => {
	it.each(UTM_POINTS)('%s', (_name, lat, lon, zone, hemisphere, easting, northing) => {
		const utm = toUtm(lat, lon)
		expect(utm.zone).toBe(zone)
		expect(utm.hemisphere).toBe(hemisphere)
		expect(Math.abs(utm.easting - easting)).toBeLessThan(1)
		expect(Math.abs(utm.northing - northing)).toBeLessThan(1)
		const back = fromUtm({ zone, hemisphere, easting, northing })
		expect(Math.abs(back.lat - lat)).toBeLessThan(ONE_METRE_DEG)
		expect(Math.abs(back.lon - lon)).toBeLessThan(ONE_METRE_DEG * 1.5)
	})

	it('projects across the edge of a zone when the zone is forced (Veness, (1, 1) in zone 30)', () => {
		const utm = toUtm(1, 1, 30)
		expect(Math.abs(utm.easting - 945396.68398)).toBeLessThan(1)
		expect(Math.abs(utm.northing - 110801.83255)).toBeLessThan(1)
	})

	it('applies the Svalbard zones', () => {
		expect(utmZoneOf(78, 15)).toBe(33)
		expect(utmZoneOf(78, 8)).toBe(31)
	})
})

const MGRS_POINTS = [
	['GeoConvert, 79.9° S 6.1° E, zone edge', -79.9, 6.1, '32CMS4324728161'],
	['GeoConvert, 33°20′ N 44°24′ E', 33 + 20 / 60, 44.4, '38SMB4488'],
	['Veness, (-1, -1)', -1, -1, '30MYD2256189402'],
	['Veness, Sydney Opera House', -33.857, 151.215, '56HLH3487352266'],
	['Veness, Christ the Redeemer', -22.9519, -43.2106, '23KPQ8346660687'],
	['Veness, (-45.6456, 23.3545)', -45.6456, 23.3545, '34GFQ8347342631'],
	['Veness, (-12.7650, -33.8765)', -12.765, -33.8765, '25LDF0485988691'],
	['Veness, Eiffel Tower', 48.8583, 2.2945, '31UDQ4825111943'],
	['Veness, Bergen', 60.39135, 5.3249, '32VKN9750800645'],
	['Movable Type, (52.2, 0.12)', 52.2, 0.12, '31UCT0318987193'],
	['Apache SIS, (40, 5)', 40, 5, '31TFE7072529672'],
] as const

const compactMgrs = (lat: number, lon: number, digits: number) => {
	const p = toMgrs(lat, lon)
	const scale = 10 ** (5 - digits)
	const pad = (v: number) => String(Math.floor(v / scale)).padStart(digits, '0')
	return `${p.zone}${p.band}${p.square}${pad(p.easting)}${pad(p.northing)}`
}

describe('MGRS (published points)', () => {
	it.each(MGRS_POINTS)('%s', (_name, lat, lon, mgrs) => {
		const digits = (mgrs.length - 5) / 2
		expect(compactMgrs(lat, lon, digits)).toBe(mgrs)
	})

	it.each(MGRS_POINTS.filter(([, , , mgrs]) => mgrs.length === 15))(
		'%s, back',
		(_name, lat, lon, mgrs) => {
			const zone = Number(mgrs.slice(0, 2))
			const back = fromMgrs({
				zone,
				band: mgrs.slice(2, 3),
				square: mgrs.slice(3, 5),
				easting: Number(mgrs.slice(5, 10)),
				northing: Number(mgrs.slice(10, 15)),
			})
			expect(back).not.toBeNull()
			expect(Math.abs((back?.lat ?? 0) - lat)).toBeLessThan(ONE_METRE_DEG * 1.5)
			expect(Math.abs((back?.lon ?? 0) - lon)).toBeLessThan(ONE_METRE_DEG * 8)
		},
	)

	it('gives the centre of a coarser square (GeoConvert: 38SMB4488 is 38n 444500 3688500)', () => {
		const back = fromMgrs(
			{ zone: 38, band: 'S', square: 'MB', easting: 44000, northing: 88000 },
			1000,
		)
		if (!back) throw new Error('not read')
		const utm = toUtm(back.lat, back.lon)
		expect(Math.abs(utm.easting - 444500)).toBeLessThan(0.01)
		expect(Math.abs(utm.northing - 3688500)).toBeLessThan(0.01)
	})

	it('refuses a square letter that does not belong to the zone', () => {
		expect(fromMgrs({ zone: 31, band: 'U', square: 'SQ', easting: 0, northing: 0 })).toBeNull()
	})
})

// The angle formats, read by `parseCoordinates` and checked through the projections against the
// same published values: IGN positions as published (DMS) and in degrees and minutes, and the
// decimal points of the Veness tests.
const IGN_DMS = [
	[`41° 55' 38.83646" N, 08° 45' 45.39912" E`, 1178591.454, 6109334.931],
	[`48° 50' 39.99029" N, 02° 25' 30.06507" E`, 657801.953, 6860641.997],
	[`50° 36' 46.26071" N, 03° 08' 18.36108" E`, 709814.694, 7057321.9],
	[`43° 16' 43.56068" N, 05° 21' 13.62144" E`, 891149.095, 6245025.923],
	[`48° 22' 49.76649" N, 04° 29' 47.75160" O`, 145754.918, 6835239.469],
] as const

const toDegreesMinutes = (text: string) =>
	text.replace(
		/(\d+)' ([\d.]+)"/g,
		(_all, m: string, sec: string) => `${(Number(m) + Number(sec) / 60).toFixed(7)}'`,
	)

describe('angle formats against published values', () => {
	const lambertOf = (text: string) => {
		const parsed = parseCoordinates(text)
		if (!parsed.ok || parsed.readings.length !== 1 || !parsed.readings[0]) throw new Error(text)
		return {
			...toLambert93(parsed.readings[0].lat, parsed.readings[0].lon),
			format: parsed.readings[0].format,
		}
	}

	it.each(IGN_DMS)('degrees minutes seconds: IGN %s', (text, x, y) => {
		const projected = lambertOf(text)
		expect(projected.format).toBe('degreesMinutesSeconds')
		expect(Math.hypot(projected.x - x, projected.y - y)).toBeLessThan(1)
	})

	it.each(IGN_DMS)('degrees and minutes: IGN %s', (text, x, y) => {
		const projected = lambertOf(toDegreesMinutes(text))
		expect(projected.format).toBe('degreesMinutes')
		expect(Math.hypot(projected.x - x, projected.y - y)).toBeLessThan(1)
	})

	it.each(UTM_POINTS.slice(2, 8))(
		'decimal degrees: %s',
		(_name, lat, lon, zone, hemisphere, easting, northing) => {
			const parsed = parseCoordinates(`${lat}, ${lon}`)
			if (!parsed.ok || !parsed.readings[0]) throw new Error('not read')
			expect(parsed.readings[0].format).toBe('decimal')
			const utm = toUtm(parsed.readings[0].lat, parsed.readings[0].lon)
			expect([utm.zone, utm.hemisphere]).toEqual([zone, hemisphere])
			expect(Math.hypot(utm.easting - easting, utm.northing - northing)).toBeLessThan(1)
		},
	)
})
