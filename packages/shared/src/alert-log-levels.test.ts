import { describe, expect, it } from 'vitest'

import { ALERT_RAISED_LEVEL_BY_CAUSE } from './alert-log-levels'
import { LOG_EVENT_CODE_LEVEL } from './log-levels'

// The rung of an Alerte depends on its cause.
describe('ALERT_RAISED_LEVEL_BY_CAUSE', () => {
	it('puts a SOS at 5, a doubt alert at 4 and a low battery at 3', () => {
		expect(ALERT_RAISED_LEVEL_BY_CAUSE).toEqual({
			sos: '5',
			check_in_missed: '4',
			signal_lost: '4',
			battery_low: '3',
			no_movement: '4',
		})
	})

	it('files acknowledging and closing at 3', () => {
		expect(LOG_EVENT_CODE_LEVEL.ALERT_ACKNOWLEDGED).toBe('3')
		expect(LOG_EVENT_CODE_LEVEL.ALERT_CLOSED).toBe('3')
	})
})
