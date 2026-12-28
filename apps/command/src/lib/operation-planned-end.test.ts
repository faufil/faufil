import { createI18nInstance } from '@faufil/i18n'
import { beforeAll, describe, expect, it } from 'vitest'

import {
	PAST_END_REFETCH_MS,
	operationRefetchInterval,
	plannedEndLabel,
	plannedEndPhase,
} from './operation-planned-end'

const MINUTE = 60_000
const now = new Date(2026, 11, 24, 13, 45).getTime()
const at = (minutesFromNow: number) => new Date(now + minutesFromNow * MINUTE).toISOString()
const open = (plannedEndAt: string | null) => ({
	status: 'ACTIVE' as const,
	plannedEndAt,
	closedAt: null,
})

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

describe('plannedEndPhase', () => {
	it('is the last hour from 60 minutes before the planned end, not at 61', () => {
		expect(plannedEndPhase(open(at(61)), now)).toBe('running')
		expect(plannedEndPhase(open(at(59)), now)).toBe('lastHour')
	})
	it('is past the end once it is reached and the sweep has not closed it yet', () => {
		expect(plannedEndPhase(open(at(0)), now)).toBe('pastEnd')
		expect(plannedEndPhase(open(at(-3)), now)).toBe('pastEnd')
	})
	it('tells a closure at the planned end from an earlier one', () => {
		const closed = (closedAt: string) => ({
			status: 'CLOSED' as const,
			plannedEndAt: at(-5),
			closedAt,
		})
		expect(plannedEndPhase(closed(at(-2)), now)).toBe('closedAtEnd')
		expect(plannedEndPhase(closed(at(-60)), now)).toBe('closed')
		expect(plannedEndPhase({ status: 'CLOSED', plannedEndAt: null, closedAt: at(-1) }, now)).toBe(
			'closed',
		)
	})
	it('changes nothing without a planned end or before the opening', () => {
		expect(plannedEndPhase(open(null), now)).toBe('none')
		expect(plannedEndPhase({ status: 'PREPARING', plannedEndAt: null, closedAt: null }, now)).toBe(
			'none',
		)
	})
})

describe('operationRefetchInterval', () => {
	it('reads the Operation once when its planned end is reached', () => {
		expect(operationRefetchInterval(open(at(10)), now)).toBe(10 * MINUTE + 1_000)
	})
	it('then every 30 seconds until it is closed', () => {
		expect(operationRefetchInterval(open(at(-1)), now)).toBe(PAST_END_REFETCH_MS)
		expect(PAST_END_REFETCH_MS).toBe(30_000)
	})
	it('stops once it is closed, and never runs without a planned end', () => {
		expect(
			operationRefetchInterval({ status: 'CLOSED', plannedEndAt: at(-1), closedAt: at(0) }, now),
		).toBe(false)
		expect(operationRefetchInterval(open(null), now)).toBe(false)
		expect(operationRefetchInterval(undefined, now)).toBe(false)
	})
})

describe('plannedEndLabel (07-pendant.png)', () => {
	const label = (end: Date) => plannedEndLabel(i18n.t, end, now, 'fr')
	it('names tomorrow and the hours left', () => {
		expect(label(new Date(2026, 11, 25, 10, 57))).toBe('Fin demain à 10:57, reste 21 h 12 min')
	})
	it('drops the day and the hours in the last hour', () => {
		expect(label(new Date(2026, 11, 24, 14, 33))).toBe('Fin à 14:33, reste 48 min')
	})
	it('says the closure is under way once the planned end has passed', () => {
		expect(label(new Date(2026, 11, 24, 13, 40))).toBe('Fin prévue à 13:40, clôture en cours')
	})
})
