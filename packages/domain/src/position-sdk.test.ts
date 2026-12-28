import { describe, expect, it } from 'vitest'

import { positionReportInputSchema } from './position'
import { sdkBatteryLevelPercent, sdkSensorValueOrNull } from './position-sdk'

describe('sdkSensorValueOrNull', () => {
	it('maps the SDK -1 "unavailable" sentinel to null', () => {
		expect(sdkSensorValueOrNull(-1)).toBeNull()
	})

	it('treats any negative as unavailable — none of these grandeurs is ever legitimately negative', () => {
		expect(sdkSensorValueOrNull(-0.5)).toBeNull()
		expect(sdkSensorValueOrNull(-999)).toBeNull()
	})

	it('passes a genuinely measured value through untouched', () => {
		expect(sdkSensorValueOrNull(180.5)).toBe(180.5)
		expect(sdkSensorValueOrNull(0)).toBe(0)
	})

	it('maps a missing value to null rather than undefined', () => {
		expect(sdkSensorValueOrNull(undefined)).toBeNull()
		expect(sdkSensorValueOrNull(null)).toBeNull()
	})
})

describe('sdkBatteryLevelPercent', () => {
	// The exact regression once shipped: the SDK's 0.0–1.0 fraction written straight into
	// a field the domain contracts as an integer 0–100.
	it('converts the SDK 0.0–1.0 fraction to an integer percentage', () => {
		expect(sdkBatteryLevelPercent(0.87)).toBe(87)
		expect(sdkBatteryLevelPercent(1)).toBe(100)
		expect(sdkBatteryLevelPercent(0)).toBe(0)
	})

	it('rounds, because the domain schema requires an integer', () => {
		expect(sdkBatteryLevelPercent(0.876)).toBe(88)
		expect(sdkBatteryLevelPercent(0.874)).toBe(87)
		expect(Number.isInteger(sdkBatteryLevelPercent(0.333) as number)).toBe(true)
	})

	it('maps iOS’s -1 (battery monitoring off) to null, not to -100', () => {
		expect(sdkBatteryLevelPercent(-1)).toBeNull()
	})

	it('maps a missing battery to null', () => {
		expect(sdkBatteryLevelPercent(undefined)).toBeNull()
		expect(sdkBatteryLevelPercent(null)).toBeNull()
	})
})

// The point of the two helpers is that their output satisfies the domain contract. Asserting
// that directly is what turns them from "two conversions" into "the bridge between the SDK's
// vocabulary and ours" — and it is the assertion whose absence let it reach production.
describe('the SDK conversions produce domain-valid readings', () => {
	function reading(overrides: Record<string, unknown>) {
		return positionReportInputSchema.safeParse({
			operationId: '00000000-0000-4000-8000-000000000000',
			lat: 45.75,
			lon: 4.85,
			accuracy: 12.4,
			capturedAt: new Date('2026-08-14T10:00:00.000Z'),
			...overrides,
		})
	}

	it('accepts a converted battery level', () => {
		expect(reading({ batteryLevel: sdkBatteryLevelPercent(0.87) }).success).toBe(true)
	})

	it('rejects the raw SDK fraction — the guard that was once missing', () => {
		expect(reading({ batteryLevel: 0.87 }).success).toBe(false)
	})

	it('accepts converted heading/speed sentinels as null', () => {
		const parsed = reading({
			heading: sdkSensorValueOrNull(-1),
			speed: sdkSensorValueOrNull(-1),
		})
		expect(parsed.success).toBe(true)
	})
})
