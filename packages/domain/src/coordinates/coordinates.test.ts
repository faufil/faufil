import { describe, expect, it } from 'vitest'
import { COORDINATE_FORMATS, formatCoordinates } from './coordinate-format'
import { parseCoordinates } from './coordinate-parse'

const near = (a: { lat: number; lon: number }, b: { lat: number; lon: number }, metres: number) =>
	Math.abs(a.lat - b.lat) * 111_000 < metres &&
	Math.abs(a.lon - b.lon) * 111_000 * Math.cos((a.lat * Math.PI) / 180) < metres

const one = (text: string, format?: Parameters<typeof parseCoordinates>[1]) => {
	const parsed = parseCoordinates(text, format)
	if (!parsed.ok) throw new Error(`${text}: ${parsed.reason}`)
	expect(parsed.readings).toHaveLength(1)
	return parsed.readings[0] as NonNullable<(typeof parsed.readings)[0]>
}

describe('formatCoordinates', () => {
	const valcroissant = { lat: 44.73912, lon: 5.4221 }
	it.each([
		['decimal', '44.73912, 5.42210'],
		['degreesMinutes', "44° 44.347' N, 5° 25.326' E"],
		['degreesMinutesSeconds', `44° 44' 20.8" N, 5° 25' 19.6" E`],
		['utm', '31T 691763 4956824'],
		['mgrs', '31T FK 91763 56824'],
		['lambert93', 'X 891719, Y 6407384'],
	] as const)('writes %s', (format, text) => {
		expect(formatCoordinates(valcroissant.lat, valcroissant.lon, format)).toEqual({
			ok: true,
			text,
		})
	})

	it('writes West as O on request, and never 60 minutes', () => {
		expect(formatCoordinates(48.38, -4.4999999, 'degreesMinutes', { westLetter: 'O' })).toEqual({
			ok: true,
			text: "48° 22.800' N, 4° 30.000' O",
		})
	})

	it('writes Lambert 93 only over metropolitan France', () => {
		expect(formatCoordinates(-21.115, 55.536, 'lambert93')).toEqual({
			ok: false,
			reason: 'outOfArea',
		})
		expect(formatCoordinates(85, 0, 'mgrs')).toEqual({ ok: false, reason: 'outOfArea' })
	})

	// Five points per format, north and south, east and west, on zone edges: written then read.
	const POINTS = [
		{ lat: 44.73912, lon: 5.4221 },
		{ lat: 41.92745, lon: 8.76261 },
		{ lat: 48.38049, lon: -4.4966 },
		{ lat: 50.61285, lon: 3.13843 },
		{ lat: 43.0, lon: 6.0 },
		{ lat: -33.857, lon: 151.215 },
		{ lat: -22.9519, lon: -43.2106 },
		{ lat: 0.13, lon: -0.2324 },
	]
	it.each(COORDINATE_FORMATS)('reads back what it writes in %s', (format) => {
		for (const point of POINTS) {
			const written = formatCoordinates(point.lat, point.lon, format)
			if (!written.ok) {
				expect(format).toBe('lambert93')
				continue
			}
			const parsed = parseCoordinates(written.text, format)
			if (!parsed.ok) throw new Error(`${written.text}: ${parsed.reason}`)
			expect(
				parsed.readings.some((reading) => near(reading, point, 2)),
				written.text,
			).toBe(true)
		}
	})
})

describe('parseCoordinates', () => {
	const point = { lat: 44.6824, lon: 5.4513 }

	it.each([
		'44.68240, 5.45130',
		'44,68240 5,45130',
		'44,68240, 5,45130',
		'  44.6824   5.4513 ',
		'N 44.6824 E 5.4513',
		'44.6824N 5.4513E',
		'5.4513 E, 44.6824 N',
	])('reads decimal degrees %j', (text) => {
		const reading = one(text)
		expect(reading.format).toBe('decimal')
		expect(near(reading, point, 1)).toBe(true)
	})

	it.each(["44° 40.944' N, 5° 27.078' E", '44 40,944 N 5 27,078 E', "N44°40.944' E5°27.078'"])(
		'reads degrees and minutes %j',
		(text) => {
			const reading = one(text)
			expect(reading.format).toBe('degreesMinutes')
			expect(near(reading, point, 2)).toBe(true)
		},
	)

	it.each([
		`44° 40' 56.6" N, 5° 27' 4.7" E`,
		'44 40 56.6 N 5 27 4.7 E',
		'44 40 56,6 5 27 4,7',
		'44°40′56.6″N 5°27′04.7″E',
	])('reads degrees minutes seconds %j', (text) => {
		const reading = one(text)
		expect(reading.format).toBe('degreesMinutesSeconds')
		expect(near(reading, point, 3)).toBe(true)
	})

	it('reads West written W or O, and South, as negative', () => {
		expect(one('45 46 12 S 4 30 0 O')).toMatchObject({
			lat: -(45 + 46 / 60 + 12 / 3600),
			lon: -4.5,
		})
		expect(one('-45.5 -4.5')).toMatchObject({ lat: -45.5, lon: -4.5 })
		expect(one('45.5 W 12.25 N')).toMatchObject({ lat: 12.25, lon: -45.5 })
	})

	it('refuses minutes of 60 and more, and two latitudes', () => {
		expect(parseCoordinates('44 60 N 5 20 E')).toEqual({ ok: false, reason: 'unrecognized' })
		expect(parseCoordinates('44 N 45 S')).toEqual({ ok: false, reason: 'unrecognized' })
		expect(parseCoordinates('95.0, 5.0')).toEqual({ ok: false, reason: 'outOfRange' })
		expect(parseCoordinates('bonjour')).toEqual({ ok: false, reason: 'unrecognized' })
		expect(parseCoordinates('   ')).toEqual({ ok: false, reason: 'empty' })
	})

	it.each([
		'31T 691763 4956824',
		'31t 691763mE 4956824mN',
		'31 T 691763, 4956824',
		'31N 691763 4956824',
	])('reads UTM %j', (text) => {
		const reading = one(text)
		expect(reading.format).toBe('utm')
		expect(near(reading, { lat: 44.73912, lon: 5.4221 }, 1)).toBe(true)
	})

	it('reads UTM in the southern hemisphere (Veness, Sydney Opera House)', () => {
		const reading = one('56H 334873.199 6252266.092')
		expect(near(reading, { lat: -33.857, lon: 151.215 }, 0.1)).toBe(true)
		// Written with the hemisphere: the northing does not fit band S, so one reading only.
		expect(near(one('56S 334873 6252266'), { lat: -33.857, lon: 151.215 }, 1)).toBe(true)
	})

	it('returns both readings when S can be band S or the southern hemisphere', () => {
		const parsed = parseCoordinates('38S 444500 3688500')
		expect(parsed.ok && parsed.readings.map((r) => Math.sign(r.lat))).toEqual([1, -1])
		const noLetter = parseCoordinates('31 691763 4956824')
		expect(noLetter.ok && noLetter.readings).toHaveLength(2)
	})

	it('refuses a UTM band that does not match the northing', () => {
		expect(parseCoordinates('31C 691763 4956824')).toEqual({ ok: false, reason: 'outOfRange' })
	})

	it.each(['31TFK9176356824', '31T FK 91763 56824', '31tfk 91763 56824'])(
		'reads MGRS %j',
		(text) => {
			const reading = one(text)
			expect(reading.format).toBe('mgrs')
			expect(near(reading, { lat: 44.73912, lon: 5.4221 }, 1)).toBe(true)
		},
	)

	it('reads a coarser MGRS as the centre of its square (GeoConvert 38SMB4488)', () => {
		const reading = one('38SMB4488')
		expect(near(reading, { lat: 33.3333, lon: 44.4 }, 1000)).toBe(true)
	})

	it('reads MGRS in the south (GeoConvert 32CMS4324728161)', () => {
		expect(near(one('32CMS4324728161'), { lat: -79.9, lon: 6.1 }, 1)).toBe(true)
	})

	// IGN, RGP station TLSE: 43° 33' 38.49045" N, 1° 28' 51.19365" E.
	it.each([
		'X 577226.111, Y 6274695.047',
		'577226 6274695',
		'577 226, 6 274 695',
		'X=577226 Y=6274695',
		'577226,111 ; 6274695,047',
	])('reads Lambert 93 %j', (text) => {
		const reading = one(text)
		expect(reading.format).toBe('lambert93')
		expect(
			near(reading, { lat: 43 + 33 / 60 + 38.49045 / 3600, lon: 1 + 28 / 60 + 51.19365 / 3600 }, 1),
		).toBe(true)
	})

	it('keeps to the imposed format', () => {
		expect(parseCoordinates('44.6824 5.4513', 'utm')).toEqual({ ok: false, reason: 'unrecognized' })
		expect(parseCoordinates('44 40 5 27', 'decimal')).toEqual({ ok: false, reason: 'unrecognized' })
		expect(one('44 40 5 27', 'degreesMinutes')).toMatchObject({ lat: 44 + 40 / 60, lon: 5.45 })
	})
})
