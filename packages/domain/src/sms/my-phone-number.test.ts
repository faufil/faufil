import { describe, expect, it } from 'vitest'

import {
	nextMyPhoneNumber,
	updateMyPhoneNumberInputSchema,
	visibleTeammatePhoneNumber,
} from './my-phone-number'

const NUMBER = '+33612345678'
const none = { phoneNumber: null, shared: false }

describe('nextMyPhoneNumber', () => {
	it('keeps a new number, not shared by default', () => {
		expect(nextMyPhoneNumber(none, { phoneNumber: NUMBER })).toEqual({
			ok: true,
			value: { phoneNumber: NUMBER, shared: false },
		})
	})

	it('shares and stops sharing a number already there', () => {
		const saved = { phoneNumber: NUMBER, shared: false }
		expect(nextMyPhoneNumber(saved, { shared: true })).toEqual({
			ok: true,
			value: { phoneNumber: NUMBER, shared: true },
		})
		expect(nextMyPhoneNumber({ ...saved, shared: true }, { shared: false })).toEqual({
			ok: true,
			value: { phoneNumber: NUMBER, shared: false },
		})
	})

	it('removing the number ends the sharing', () => {
		expect(nextMyPhoneNumber({ phoneNumber: NUMBER, shared: true }, { phoneNumber: null })).toEqual(
			{ ok: true, value: null },
		)
	})

	it('refuses to share without a number', () => {
		expect(nextMyPhoneNumber(none, { shared: true })).toEqual({ ok: false })
		expect(
			nextMyPhoneNumber(
				{ phoneNumber: NUMBER, shared: false },
				{ phoneNumber: null, shared: true },
			),
		).toEqual({ ok: false })
	})

	it('a number and its sharing can be given together', () => {
		expect(nextMyPhoneNumber(none, { phoneNumber: NUMBER, shared: true })).toEqual({
			ok: true,
			value: { phoneNumber: NUMBER, shared: true },
		})
	})
})

describe('updateMyPhoneNumberInputSchema', () => {
	it('takes E.164 only', () => {
		expect(updateMyPhoneNumberInputSchema.safeParse({ phoneNumber: NUMBER }).success).toBe(true)
		expect(
			updateMyPhoneNumberInputSchema.safeParse({ phoneNumber: '06 12 34 56 78' }).success,
		).toBe(false)
	})
})

describe('visibleTeammatePhoneNumber', () => {
	const shared = {
		phoneNumber: NUMBER,
		shared: true,
		teammatesEnabled: true,
		operationClosed: false,
	}

	it('gives the number when shared, the setting on and the Operation open', () => {
		expect(visibleTeammatePhoneNumber(shared)).toBe(NUMBER)
	})

	it('hides it when any condition is missing', () => {
		expect(visibleTeammatePhoneNumber({ ...shared, shared: false })).toBeNull()
		expect(visibleTeammatePhoneNumber({ ...shared, shared: null })).toBeNull()
		expect(visibleTeammatePhoneNumber({ ...shared, teammatesEnabled: false })).toBeNull()
		expect(visibleTeammatePhoneNumber({ ...shared, operationClosed: true })).toBeNull()
	})
})
