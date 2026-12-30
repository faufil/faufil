import { ownSosFromAlerts } from './own-sos'
import { resolveKeptSosView } from './sos-kept-view'
import { receiptOf } from './sos-receipt'

const OP = '11111111-1111-4111-8111-111111111111'
const openedAt = '2026-12-29T14:04:00.000Z'
const alert = {
	id: 'a1',
	cause: 'sos',
	state: 'acknowledged',
	openedAt,
	acknowledgedByName: 'Claire Vernet',
}

describe('the SOS receipt', () => {
	it('reads when the server received the SOS and who took it in hand', () => {
		expect(receiptOf(alert)).toEqual({ receivedAt: Date.parse(openedAt), by: 'Claire Vernet' })
		expect(receiptOf({ acknowledgedByName: null })).toEqual({})
	})

	it('is kept on the phone, so the panel shows it after the app was closed', () => {
		const kept = ownSosFromAlerts(OP, [alert], 5)
		expect(resolveKeptSosView(undefined, [], OP, kept)).toEqual({
			kind: 'acknowledged',
			alertId: 'a1',
			unconfirmed: true,
			receivedAt: Date.parse(openedAt),
			by: 'Claire Vernet',
		})
	})

	it('comes with the server answer too', () => {
		expect(resolveKeptSosView([alert], [], OP, null)).toEqual({
			kind: 'acknowledged',
			alertId: 'a1',
			receivedAt: Date.parse(openedAt),
			by: 'Claire Vernet',
		})
	})
})
