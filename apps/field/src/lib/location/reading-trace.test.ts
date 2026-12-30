import type { Location } from 'react-native-background-geolocation'

import {
	__resetDiagnosticLogForTests,
	getDiagnosticLogEntries,
	logDiagnosticEvent,
} from '../diagnostic-log'
import { describeSoloReading, logSoloReading, resetSoloReadingTrace } from './reading-trace'

jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: jest.fn().mockResolvedValue(null),
		setItem: jest.fn().mockResolvedValue(undefined),
	},
}))

const LAT = 45.188529
const LON = 5.724524

function location(overrides: Partial<Location> = {}, coords: Partial<Location['coords']> = {}) {
	return {
		timestamp: '2026-12-28T15:21:05.000Z',
		recorded_at: '2026-12-28T15:21:06.000Z',
		age: 1200,
		odometer: 0,
		odometer_error: 0,
		is_moving: true,
		uuid: 'abcdef12-3456-7890',
		event: undefined,
		coords: { latitude: LAT, longitude: LON, accuracy: 12.4, speed: 1.3, heading: -1, ...coords },
		battery: { is_charging: false, level: 0.8 },
		activity: { type: 'walking', confidence: 90 },
		...overrides,
	} as Location
}

// Every way a coordinate could leak into a line: the full value, rounded to three
// decimals, or any number with three decimals or more.
function expectNoCoordinate(line: string, lat: number, lon: number) {
	for (const value of [lat, lon]) {
		expect(line).not.toContain(String(value))
		expect(line).not.toContain(value.toFixed(3))
	}
	expect(line).not.toMatch(/-?\d{1,3}\.\d{3,}/)
}

beforeEach(() => {
	__resetDiagnosticLogForTests()
	resetSoloReadingTrace()
	jest.restoreAllMocks()
})

describe('describeSoloReading', () => {
	it('says where the reading came from and what it carried', () => {
		const line = describeSoloReading(
			location({ event: 'motionchange' }),
			'location',
			Date.parse('2026-12-28T15:21:07.000Z'),
			null,
		)
		expect(line).toBe(
			'Relevé location/motionchange, pris 15:21:05Z, enregistré 15:21:06Z, reçu 15:21:07Z, ' +
				'âge 1200 ms, vitesse oui, cap non, précision 12 m, pas de relevé précédent, ' +
				'en mouvement, activité walking, id abcdef12',
		)
	})

	it('gives the distance and the time since the previous reading', () => {
		const line = describeSoloReading(location(), 'heartbeat', Date.now(), {
			lat: LAT + 0.001,
			lon: LON,
			capturedAtMs: Date.parse('2026-12-28T15:20:05.000Z'),
		})
		expect(line).toContain('111 m et 60 s après le précédent')
	})

	it('flags a sample or a simulated reading', () => {
		const line = describeSoloReading(location({ sample: true, mock: true }), 'location', 0, null)
		expect(line.startsWith('Relevé location (échantillon, simulé),')).toBe(true)
	})
})

describe('logSoloReading', () => {
	it('writes no latitude nor longitude, whatever the reading', () => {
		const readings = [
			location(),
			location({}, { latitude: -33.868819, longitude: 151.209295 }),
			location({ event: 'heartbeat' }, { latitude: 0.000123, longitude: -0.98765 }),
		]
		for (const reading of readings) logSoloReading(reading, 'location')
		const lines = getDiagnosticLogEntries(24 * 365).map((entry) => entry.message)
		expect(lines).toHaveLength(3)
		for (const line of lines) {
			for (const reading of readings) {
				expectNoCoordinate(line, reading.coords.latitude, reading.coords.longitude)
			}
		}
	})

	it('measures from the previous reading, until the Sortie ends', () => {
		logSoloReading(location(), 'location')
		logSoloReading(location({}, { latitude: LAT + 0.001 }), 'location')
		resetSoloReadingTrace()
		logSoloReading(location(), 'location')
		const lines = getDiagnosticLogEntries(24 * 365).map((entry) => entry.message)
		expect(lines[0]).toContain('pas de relevé précédent')
		expect(lines[1]).toContain('111 m et 0 s après le précédent')
		expect(lines[2]).toContain('pas de relevé précédent')
	})

	// Two readings and a motion line a minute, plus a burst of fast fixes every
	// five minutes: the export still reaches back the full two hours.
	it('keeps the whole 2-hour export during a Sortie', () => {
		const start = Date.parse('2026-12-28T15:00:00.000Z')
		const now = jest.spyOn(Date, 'now')
		for (let minute = 0; minute < 180; minute++) {
			now.mockReturnValue(start + minute * 60_000)
			const readings = minute % 5 === 0 ? 10 : 2
			for (let i = 0; i < readings; i++) logSoloReading(location(), 'location')
			logDiagnosticEvent('info', 'Mouvement : en mouvement')
		}
		const lastMinute = start + 179 * 60_000
		const exported = getDiagnosticLogEntries(2)
		expect(exported[0]?.timestamp).toBe(lastMinute - 2 * 60 * 60_000)
	})
})
