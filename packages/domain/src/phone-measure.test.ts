import { describe, expect, it } from 'vitest'

import { phoneMeasureRowSchema, sdkPositionMeasure } from './phone-measure'
import { isPhoneMeasured, parsePhoneMeasuresUsers } from './phone-measure-users'

describe('PHONE_MEASURES_USERS', () => {
	it('empty means nobody, a list means those ids, * means everyone', () => {
		expect(parsePhoneMeasuresUsers('')).toEqual([])
		expect(isPhoneMeasured(parsePhoneMeasuresUsers(''), 'u1')).toBe(false)
		expect(parsePhoneMeasuresUsers(' u1, u2 ,')).toEqual(['u1', 'u2'])
		expect(isPhoneMeasured(['u1', 'u2'], 'u2')).toBe(true)
		expect(isPhoneMeasured(['u1', 'u2'], 'u3')).toBe(false)
		expect(parsePhoneMeasuresUsers('*')).toBe('*')
		expect(isPhoneMeasured('*', 'anyone')).toBe(true)
	})
})

describe('sdkPositionMeasure', () => {
	it('reads what the SDK already sends with a position', () => {
		expect(
			sdkPositionMeasure({
				coords: { latitude: 45, longitude: 5, accuracy: 5, altitude: 312.5 },
				battery: { level: 0.5, is_charging: true },
				is_moving: true,
				activity: { type: 'on_foot', confidence: 87 },
				event: 'motionchange',
				odometer: 1234.5,
			}),
		).toEqual({
			isCharging: true,
			isMoving: true,
			activity: 'on_foot',
			activityConfidence: 87,
			event: 'motionchange',
			odometer: 1234.5,
			altitude: 312.5,
		})
	})

	it('turns a missing or malformed field into null', () => {
		expect(
			sdkPositionMeasure({
				battery: { is_charging: 'yes' },
				is_moving: 1,
				activity: { type: 42, confidence: 400 },
				odometer: Number.NaN,
				coords: null,
			}),
		).toEqual({
			isCharging: null,
			isMoving: null,
			activity: null,
			activityConfidence: null,
			event: null,
			odometer: null,
			altitude: null,
		})
		expect(sdkPositionMeasure(null).isMoving).toBeNull()
	})
})

describe('phoneMeasureRowSchema', () => {
	const row = {
		operationId: '0194a6b0-0000-7000-8000-000000000001',
		capturedAt: '2026-12-27T10:00:00.000Z',
		launchId: 'L1',
		seq: 3,
	}

	it('accepts a row with only its time, launch and number, the date as an ISO string', () => {
		const parsed = phoneMeasureRowSchema.parse(row)
		expect(parsed.capturedAt).toEqual(new Date('2026-12-27T10:00:00.000Z'))
	})

	it('refuses an unknown network or a signal out of 0 to 4', () => {
		expect(phoneMeasureRowSchema.safeParse({ ...row, network: '6g' }).success).toBe(false)
		expect(phoneMeasureRowSchema.safeParse({ ...row, signal: 5 }).success).toBe(false)
		expect(phoneMeasureRowSchema.safeParse({ ...row, network: 'cellular' }).success).toBe(true)
	})
})
