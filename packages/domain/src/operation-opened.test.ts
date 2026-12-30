import { describe, expect, it } from 'vitest'

import { notificationCategoryOf } from './notification-actions'
import { notificationFamilyOf } from './notification-family'
import { notificationTextStem } from './notification-text'
import { OPERATION_OPENED_CODE, isOperationOpening, operationOpenedIn } from './operation-opened'

describe('isOperationOpening', () => {
	it('is an Operation status change to ACTIVE', () => {
		expect(
			isOperationOpening({ code: 'OPERATION_STATUS_CHANGED', newStatusCode: 'ACTIVE' }),
		).toBe(true)
	})

	it.each(['CLOSED', 'PREPARING', null, undefined])('is not a change to %s', (newStatusCode) => {
		expect(isOperationOpening({ code: 'OPERATION_STATUS_CHANGED', newStatusCode })).toBe(false)
	})

	it('is not an Asset status change, even to a status coded ACTIVE', () => {
		expect(isOperationOpening({ code: 'ASSET_STATUS_CHANGED', newStatusCode: 'ACTIVE' })).toBe(
			false,
		)
	})
})

describe('the « Opération ouverte » notification', () => {
	it('rings as a Destination', () => {
		expect(notificationFamilyOf({ code: OPERATION_OPENED_CODE, level: '2' })).toBe('destination')
	})

	it('has its own text and its « Ouvrir » button', () => {
		expect(notificationTextStem({ code: OPERATION_OPENED_CODE, level: '2' })).toBe(
			'operationOpened',
		)
		expect(notificationCategoryOf({ code: OPERATION_OPENED_CODE, family: 'destination' })).toBe(
			'operation-opened',
		)
	})

	// An App Terrain released before this code reads it with its own copy of this function,
	// where the code is missing: it falls back to the generic text, never to a key.
	it('reads as the generic text for a code a build does not know', () => {
		expect(notificationTextStem({ code: 'A_CODE_FROM_A_NEWER_SERVER', level: '2' })).toBe(
			'generic',
		)
	})
})

describe('operationOpenedIn', () => {
	it('names the Operation of a pressed « Opération ouverte »', () => {
		expect(operationOpenedIn({ code: OPERATION_OPENED_CODE, operationId: 'op-1' })).toBe('op-1')
	})

	it('is null for any other notification', () => {
		expect(operationOpenedIn({ code: 'MESSAGE_SENT', operationId: 'op-1' })).toBeNull()
		expect(operationOpenedIn(undefined)).toBeNull()
	})
})
