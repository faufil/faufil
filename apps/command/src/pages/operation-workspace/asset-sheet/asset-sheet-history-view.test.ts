import { describe, expect, it } from 'vitest'

import {
	bandLayout,
	colorTrace,
	filterKinds,
	groupByDay,
	hereMark,
	isVisibleUnder,
	positionAt,
	toEvent,
	toSegment,
} from './asset-sheet-history-view'

const at = (hhmm: string, day = 24) => new Date(2026, 11, day, ...hhmm.split(':').map(Number))
const status = (code: string) => ({ statusId: null, code, label: null })

describe('filterKinds', () => {
	it('asks for every kind under « Tout », one kind otherwise', () => {
		expect(filterKinds('all')).toBeUndefined()
		expect(filterKinds('dispatch')).toEqual(['dispatch'])
		expect(filterKinds('crew')).toEqual(['crew'])
	})

	it('keeps a chosen event only where its kind is shown', () => {
		expect(isVisibleUnder('all', 'other')).toBe(true)
		expect(isVisibleUnder('status', 'status')).toBe(true)
		expect(isVisibleUnder('status', 'message')).toBe(false)
		expect(isVisibleUnder('dispatch', 'other')).toBe(false)
	})
})

describe('groupByDay', () => {
	it('cuts the list at each local day, most recent first', () => {
		const events = [
			{ id: 'c', at: at('09:00', 25) },
			{ id: 'b', at: at('23:59', 24) },
			{ id: 'a', at: at('08:00', 24) },
		]
		const days = groupByDay(events)
		expect(days.map((day) => day.events.map((event) => event.id))).toEqual([['c'], ['b', 'a']])
		expect(days[1]?.day.since).toEqual(at('00:00', 24))
		expect(days[1]?.day.until).toEqual(at('00:00', 25))
	})
})

describe('bandLayout', () => {
	const day = { since: at('00:00'), until: at('00:00', 25) }

	it('starts at the first status of the day and ends now while it lasts', () => {
		const layout = bandLayout(
			[
				{ status: status('available'), startedAt: at('11:00'), endedAt: at('11:30') },
				{ status: status('en_route'), startedAt: at('11:30'), endedAt: null },
			],
			day,
			at('13:00'),
		)
		expect(layout?.start).toEqual(at('11:00'))
		expect(layout?.end).toEqual(at('13:00'))
		expect(layout?.segments.map((segment) => segment.weight)).toEqual([25, 75])
		expect(layout?.segments[1]?.endedAt).toEqual(at('13:00'))
		expect(layout?.ticks.map((tick) => [tick.at.getHours(), Math.round(tick.left)])).toEqual([
			[11, 0],
			[12, 50],
			[13, 100],
		])
	})

	it('spaces the hours out on a long day', () => {
		const layout = bandLayout(
			[{ status: status('available'), startedAt: at('06:10'), endedAt: at('21:00') }],
			day,
			at('23:00'),
		)
		const hours = layout?.ticks.map((tick) => tick.at.getHours())
		expect(hours).toEqual([9, 12, 15, 18, 21])
	})

	it('fills the band and names its ends when it lasts less than an hour', () => {
		const layout = bandLayout(
			[{ status: status('available'), startedAt: at('13:05'), endedAt: null }],
			day,
			at('13:20'),
		)
		expect(layout?.segments.map((segment) => segment.weight)).toEqual([100])
		expect(layout?.ticks.map((tick) => [tick.at, tick.left])).toEqual([
			[at('13:05'), 0],
			[at('13:20'), 100],
		])
	})

	it('has nothing to draw without a status that day', () => {
		expect(bandLayout([], day, at('13:00'))).toBeNull()
	})
})

describe('positionAt', () => {
	const points = [
		{ lat: 1, lon: 1, capturedAt: at('13:00') },
		{ lat: 2, lon: 2, capturedAt: at('13:30') },
		{ lat: 3, lon: 3, capturedAt: at('14:00') },
	]

	it('takes the last position known at that time', () => {
		expect(positionAt(points, at('13:45'))?.lat).toBe(2)
		expect(positionAt(points, at('13:30'))?.lat).toBe(2)
	})

	it('has none before the first position', () => {
		expect(positionAt(points, at('12:59'))).toBeNull()
		expect(positionAt([], at('12:59'))).toBeNull()
	})
})

describe('hereMark', () => {
	const t = (key: string, values?: Record<string, unknown>) => `${key} ${values?.time}`

	it('says « Ici à » the event time when the position is fresh', () => {
		const point = { lat: 2, lon: 1, capturedAt: at('13:30') }
		expect(hereMark(t, at('13:32'), point, 'fr')).toEqual({
			lat: 2,
			lon: 1,
			label: 'workspace.assetSheet.history.hereAt 13:32',
		})
	})

	it('gives the position time when it is more than 5 minutes old', () => {
		const point = { lat: 2, lon: 1, capturedAt: at('13:14') }
		expect(hereMark(t, at('13:32'), point, 'fr').label).toBe(
			'workspace.assetSheet.lastPositionAt 13:14',
		)
	})
})

describe('toEvent and toSegment', () => {
	it('turns the dates the server sent as strings back into dates', () => {
		const event = toEvent({
			id: 'r:1',
			at: '2026-12-24T13:00:00.000Z',
			kind: 'status',
			code: 'POSITIONS_RESUMED',
			lostAt: '2026-12-24T12:47:00.000Z',
		})
		expect(event.at).toEqual(new Date('2026-12-24T13:00:00.000Z'))
		expect(event.code === 'POSITIONS_RESUMED' && event.lostAt).toEqual(
			new Date('2026-12-24T12:47:00.000Z'),
		)
		const segment = toSegment({
			status: null,
			startedAt: '2026-12-24T13:00:00.000Z',
			endedAt: null,
		})
		expect(segment.startedAt).toEqual(new Date('2026-12-24T13:00:00.000Z'))
		expect(segment.endedAt).toBeNull()
	})
})

describe('colorTrace', () => {
	const segments = [
		{ status: status('available'), startedAt: at('13:00'), endedAt: at('13:10') },
		{ status: status('en_route'), startedAt: at('13:10'), endedAt: null },
	]
	const colorOf = (s: { code: string | null } | null) => (s?.code === 'en_route' ? 'blue' : 'green')

	it('draws each stretch in the colour of the status it was in, joined at the change', () => {
		const lines = colorTrace(
			[
				{ lat: 1, lon: 10, capturedAt: at('13:05') },
				{ lat: 2, lon: 20, capturedAt: at('13:08') },
				{ lat: 3, lon: 30, capturedAt: at('13:12') },
			],
			segments,
			colorOf,
		)
		expect(lines).toEqual([
			{
				color: 'green',
				pieces: [
					[
						[10, 1],
						[20, 2],
					],
				],
			},
			{
				color: 'blue',
				pieces: [
					[
						[20, 2],
						[30, 3],
					],
				],
			},
		])
	})

	it('does not join two stretches across a gap in the positions', () => {
		const lines = colorTrace(
			[
				{ lat: 1, lon: 10, capturedAt: at('13:05') },
				{ lat: 3, lon: 30, capturedAt: at('13:30') },
			],
			segments,
			colorOf,
		)
		expect(lines.map((line) => line.pieces)).toEqual([[[[10, 1]]], [[[30, 3]]]])
	})
})
