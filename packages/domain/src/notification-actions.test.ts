import { describe, expect, it } from 'vitest'

import { notificationCategoryOf } from './notification-actions'

describe('notificationCategoryOf', () => {
	it.each([
		['ALERT_RAISED', 'sos', 'alert'],
		['ALERT_ESCALATED', 'sos', 'alert'],
		['ALERT_RAISED', 'urgent', 'alert'],
		['MESSAGE_SENT', 'message', 'message'],
		['MESSAGE_SENT', 'urgent', 'message'],
		['POI_ASSIGNMENT_CREATED', 'destination', 'destination'],
	] as const)('%s (%s) gets the %s buttons', (code, family, category) => {
		expect(notificationCategoryOf({ code, family })).toBe(category)
	})

	it.each([
		['ALERT_RAISED', 'information'], // A low battery
		['ALERT_ACKNOWLEDGED', 'information'],
		['ALERT_CLOSED', 'information'],
		['POI_ASSIGNMENT_ARRIVED', 'destination'],
		['POI_ASSIGNMENT_UNASSIGNED', 'destination'],
		['ASSET_STATUS_CHANGED', 'information'],
		['SOS_LIFTED', 'information'],
	] as const)('%s (%s) has no button', (code, family) => {
		expect(notificationCategoryOf({ code, family })).toBeNull()
	})
})
