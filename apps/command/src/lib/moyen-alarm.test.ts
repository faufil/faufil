import { describe, expect, it } from 'vitest'

import { alarmsByAsset, gravestAlarm, isAttenuated, isMoyenAlarmCause } from './moyen-alarm'

const NOW = Date.parse('2026-12-20T12:00:00Z')
const ago = (minutes: number) => new Date(NOW - minutes * 60_000)

describe('moyen alarm', () => {
	it('keeps battery_low out of the alarm causes', () => {
		expect(isMoyenAlarmCause('sos')).toBe(true)
		expect(isMoyenAlarmCause('check_in_missed')).toBe(true)
		expect(isMoyenAlarmCause('signal_lost')).toBe(true)
		expect(isMoyenAlarmCause('battery_low')).toBe(false)
	})

	it('picks the gravest alarm, then the oldest', () => {
		const sos = { cause: 'sos' as const, openedAt: ago(1) }
		const missed = { cause: 'check_in_missed' as const, openedAt: ago(30) }
		const lost = { cause: 'signal_lost' as const, openedAt: ago(60) }
		expect(gravestAlarm(missed, sos)).toBe(sos)
		expect(gravestAlarm(lost, missed)).toBe(missed)
		expect(gravestAlarm({ ...missed, openedAt: ago(5) }, missed)).toBe(missed)
	})

	it('never fades a Moyen in alarm, whoever else is selected', () => {
		expect(isAttenuated(true, false, false)).toBe(true)
		expect(isAttenuated(true, false, true)).toBe(false)
		expect(isAttenuated(false, false, false)).toBe(false)
		expect(isAttenuated(true, true, false)).toBe(false)
	})

	it('keeps one open alarm per Moyen, ignoring battery_low and closed Alertes', () => {
		const alert = (assetId: string, cause: string, state: string, minutes: number) => ({
			assetId,
			cause,
			state,
			openedAt: ago(minutes).toISOString(),
		})
		const byAsset = alarmsByAsset([
			alert('a', 'battery_low', 'open', 50),
			alert('a', 'signal_lost', 'open', 40),
			alert('a', 'check_in_missed', 'acknowledged', 10),
			alert('b', 'sos', 'closed', 5),
			alert('c', 'battery_low', 'open', 5),
		])
		expect([...byAsset.keys()]).toEqual(['a'])
		expect(byAsset.get('a')?.cause).toBe('check_in_missed')
	})
})
