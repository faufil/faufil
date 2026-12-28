import { statusOutcomeToast } from './status-outcome-toast'

// « Moi » and « Plus › Mettre le suivi en pause » tell the same thing for the same
// status write: one rule, so the two screens cannot drift apart again.
// The key itself stands in for the translation.
const t = (key: string) => key

describe('statusOutcomeToast', () => {
	it('says nothing when the write went through', () => {
		expect(statusOutcomeToast({ kind: 'sent' }, t, 'status')).toBeNull()
	})

	it('says the write will leave when the network is back', () => {
		expect(statusOutcomeToast({ kind: 'queued', accepted: true }, t, 'status')).toMatchObject({
			message: 'field.outbox.queued',
			tone: 'success',
		})
	})

	it('warns when the queue was full and nothing was kept', () => {
		expect(statusOutcomeToast({ kind: 'queued', accepted: false }, t, 'status')).toMatchObject({
			message: 'field.outbox.full',
			tone: 'warning',
		})
	})

	it('warns when the server refused the write', () => {
		expect(
			statusOutcomeToast({ kind: 'gave-up', messageKey: 'some.unknown.key' }, t, 'status'),
		).toMatchObject({
			message: 'field.outbox.failureRefused',
			tone: 'warning',
		})
	})
})
