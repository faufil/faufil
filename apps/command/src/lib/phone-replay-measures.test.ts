import { describe, expect, it } from 'vitest'

import { REPLAY_CSV_COLUMNS, replayCsv } from './phone-replay-csv'
import {
	type ReplayMeasureInput,
	batteryDrainByNetwork,
	holdSpans,
	mainNetwork,
	measureTracks,
	spanAt,
	withPhoneState,
} from './phone-replay-measures'
import type { ReplayViewPoint } from './phone-replay-view'

// Invented measures, minutes after 08:00 UTC.
const T0 = Date.UTC(2026, 11, 26, 8, 0, 0)
const min = (m: number) => T0 + m * 60_000

function phone(m: number, fields: Partial<ReplayMeasureInput> = {}): ReplayMeasureInput {
	return {
		source: 'phone',
		capturedAt: new Date(min(m)).toISOString(),
		batteryLevel: null,
		isCharging: null,
		network: null,
		signal: null,
		powerSaver: null,
		appState: null,
		launchId: 'L1',
		exitReason: null,
		...fields,
	}
}

function point(m: number): ReplayViewPoint {
	return {
		...{ lat: 45, lon: 6, accuracy: 8, speed: null, heading: null, batteryLevel: 90 },
		...{ capturedAt: min(m), receivedAt: min(m) + 1000, lagSeconds: 1 },
	}
}

/** One measure a minute from `from` to `to`, included. */
const everyMinute = (
	from: number,
	to: number,
	fields: (m: number) => Partial<ReplayMeasureInput>,
) => Array.from({ length: to - from + 1 }, (_, i) => phone(from + i, fields(from + i)))

describe('holdSpans', () => {
	it('holds a value 90 s at most, then leaves the minute empty', () => {
		const spans = holdSpans([
			{ at: min(0), value: '4g' },
			{ at: min(1), value: '4g' },
			{ at: min(10), value: '4g' },
		])
		expect(spans).toEqual([
			{ from: min(0), to: min(2.5), value: '4g' },
			{ from: min(10), to: min(11.5), value: '4g' },
		])
		expect(spanAt(spans, min(5))).toBeNull()
		expect(spanAt(spans, min(2))?.value).toBe('4g')
	})
})

describe('measureTracks', () => {
	it('draws nothing for a Suivi without any measure', () => {
		const tracks = measureTracks([])
		expect(tracks.network).toEqual([])
		expect(tracks.app).toEqual([])
		expect(tracks.hasSignal).toBe(false)
		expect(withPhoneState([point(0)], tracks)[0]?.phone).toBeUndefined()
		expect(batteryDrainByNetwork([])).toEqual([])
	})

	it('covers only the measured part of the Suivi', () => {
		const tracks = measureTracks(everyMinute(30, 40, () => ({ network: '4g', signal: 3 })))
		const [early, late] = withPhoneState([point(10), point(35)], tracks)
		expect(early?.phone?.network).toBeNull()
		expect(late?.phone).toMatchObject({ network: '4g', signal: 3 })
	})

	it('does not carry a network across a gap where it changed', () => {
		const tracks = measureTracks([
			...everyMinute(0, 5, () => ({ network: '4g' })),
			...everyMinute(15, 20, () => ({ network: 'wifi' })),
		])
		expect(tracks.network.map(({ value }) => value)).toEqual(['4g', 'wifi'])
		expect(spanAt(tracks.network, min(6.4))?.value).toBe('4g')
		expect(spanAt(tracks.network, min(10))).toBeNull()
		expect(spanAt(tracks.network, min(15))?.value).toBe('wifi')
	})

	it('reads no network as signal 0, and an iPhone as no signal at all', () => {
		const android = measureTracks([phone(0, { network: 'none', signal: null })])
		expect(spanAt(android.signal, min(0))?.value).toBe(0)
		const iphone = measureTracks(everyMinute(0, 5, () => ({ network: '4g' })))
		expect(iphone.hasSignal).toBe(false)
	})

	it('marks the app stopped between two launches, with the reason the new one gives', () => {
		const tracks = measureTracks([
			...everyMinute(0, 3, () => ({ appState: 'background' })),
			phone(12, { appState: 'foreground', launchId: 'L2', exitReason: 'low_memory' }),
		])
		expect(tracks.app).toEqual([
			{ from: min(0), to: min(4.5), value: 'background' },
			{ from: min(4.5), to: min(12), value: { stopped: 'low_memory' } },
			{ from: min(12), to: min(13.5), value: 'foreground' },
		])
	})

	it('shows the power saver in place of « in the background »', () => {
		const tracks = measureTracks([phone(0, { appState: 'background', powerSaver: true })])
		expect(tracks.app[0]?.value).toBe('powerSaver')
	})
})

describe('batteryDrainByNetwork', () => {
	it('gives the loss per hour on each network, highest first, without charging', () => {
		const measures = [
			...everyMinute(0, 30, (m) => ({ network: '4g', batteryLevel: 90 - Math.floor(m / 10) })),
			...everyMinute(31, 61, (m) => ({
				network: 'none',
				batteryLevel: 87 - Math.floor((m - 31) / 5),
			})),
			...everyMinute(62, 90, () => ({ network: 'wifi', batteryLevel: 80, isCharging: true })),
		]
		const drains = batteryDrainByNetwork(measures)
		expect(drains.map(({ network }) => network)).toEqual(['none', '4g'])
		expect(drains[0]?.perHour).toBeCloseTo(12, 0)
		expect(drains[1]?.perHour).toBeCloseTo(5.8, 1)
	})

	it('draws no bar under 10 minutes of measures', () => {
		const drains = batteryDrainByNetwork(
			everyMinute(0, 8, (m) => ({ network: '3g', batteryLevel: 90 - m })),
		)
		expect(drains).toEqual([{ network: '3g', seconds: 480, perHour: null }])
	})

	it('draws no bar for less than 2 points lost on an iPhone, whose level moves by 5', () => {
		const flat = batteryDrainByNetwork(
			everyMinute(0, 30, () => ({ network: '4g', batteryLevel: 85 })),
		)
		expect(flat[0]?.perHour).toBeNull()
		const step = batteryDrainByNetwork(
			everyMinute(0, 30, (m) => ({ network: '4g', batteryLevel: m < 20 ? 85 : 80 })),
		)
		expect(step[0]?.perHour).toBeCloseTo(10, 5)
	})

	it('counts nothing across a gap of more than 90 s', () => {
		const drains = batteryDrainByNetwork([
			...everyMinute(0, 12, () => ({ network: '4g', batteryLevel: 91 })),
			phone(40, { network: '4g', batteryLevel: 71 }),
		])
		expect(drains[0]).toEqual({ network: '4g', seconds: 720, perHour: 0 })
	})
})

describe('mainNetwork', () => {
	it('is the network seen longest over the stretch, never none', () => {
		const tracks = measureTracks([
			...everyMinute(0, 2, () => ({ network: '2g' })),
			...everyMinute(3, 20, () => ({ network: 'none' })),
		])
		expect(mainNetwork(tracks.network, min(0), min(20))).toBe('2g')
		expect(mainNetwork(tracks.network, min(30), min(40))).toBeNull()
	})
})

describe('replayCsv', () => {
	it('adds the network, signal, charge and app state of each point', () => {
		const tracks = measureTracks([
			phone(0, { network: '4g', signal: 2, isCharging: false, appState: 'background' }),
		])
		const csv = replayCsv(withPhoneState([point(0), point(5)], tracks), REPLAY_CSV_COLUMNS)
		const [header, first, second] = csv.split('\r\n')
		expect(header?.split(',').slice(-4)).toEqual(['network', 'signal', 'charging', 'app'])
		expect(first?.split(',').slice(-4)).toEqual(['4g', '2', 'false', 'background'])
		expect(second?.split(',').slice(-4)).toEqual(['', '', '', ''])
	})
})
