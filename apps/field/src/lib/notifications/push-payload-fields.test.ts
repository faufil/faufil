import { bodyOf, optionalFields } from './push-payload-fields'

const t = (key: string) => key

describe('optionalFields', () => {
	it('keeps the well-formed fields of a newer server', () => {
		expect(
			optionalFields({
				collapseKey: 'alert-a1-acknowledged',
				displayKey: 'alert-a1',
				alertId: 'a1',
				alertCause: 'sos',
				dispatchId: 'd1',
				autoAdvance: true,
			}),
		).toEqual({
			collapseKey: 'alert-a1-acknowledged',
			displayKey: 'alert-a1',
			alertId: 'a1',
			alertCause: 'sos',
			dispatchId: 'd1',
			autoAdvance: true,
		})
	})

	it('drops a malformed field and keeps the rest', () => {
		expect(
			optionalFields({ displayKey: 3, alertCause: 'meteor', autoAdvance: 'yes', alertId: 'a1' }),
		).toEqual({ alertId: 'a1' })
	})
})

describe('bodyOf', () => {
	const payload = {
		code: 'ALERT_ACKNOWLEDGED',
		operationId: 'op',
		logEntryId: 'l',
		level: '3',
		target: 'Alerts',
		renderMode: 'alert' as const,
		family: 'information' as const,
	}

	it('names the cause of an Alerte other than an SOS', () => {
		expect(bodyOf({ ...payload, alertCause: 'signal_lost' }, 'alertAcknowledged', t)).toBe(
			'field.alerts.causeSignalLost',
		)
	})

	it('keeps the stem’s text for an SOS, or without a cause', () => {
		expect(bodyOf({ ...payload, alertCause: 'sos' }, 'sosAcknowledged', t)).toBe(
			'field.notifications.push.sosAcknowledged.body',
		)
		expect(bodyOf(payload, 'alertClosed', t)).toBe('field.notifications.push.alertClosed.body')
	})
})
