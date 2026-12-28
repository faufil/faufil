import {
	__resetSessionRevocationForTests,
	isSessionRevoked,
	recordSessionRevoked,
	resetSessionRevocation,
	subscribeToSessionRevocation,
} from './session-revocation-store'

beforeEach(() => {
	__resetSessionRevocationForTests()
})

describe('session revocation store', () => {
	it('starts un-revoked', () => {
		expect(isSessionRevoked()).toBe(false)
	})

	it('trips on recordSessionRevoked and notifies subscribers', () => {
		const listener = jest.fn()
		subscribeToSessionRevocation(listener)

		recordSessionRevoked()

		expect(isSessionRevoked()).toBe(true)
		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('does not notify again for a second trip while already revoked — one event, not one per failing request', () => {
		const listener = jest.fn()
		subscribeToSessionRevocation(listener)

		recordSessionRevoked()
		recordSessionRevoked()
		recordSessionRevoked()

		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('an unsubscribed listener is not notified', () => {
		const listener = jest.fn()
		const unsubscribe = subscribeToSessionRevocation(listener)
		unsubscribe()

		recordSessionRevoked()

		expect(listener).not.toHaveBeenCalled()
	})

	it('resetSessionRevocation clears the flag so a later trip can notify again', () => {
		const listener = jest.fn()
		subscribeToSessionRevocation(listener)
		recordSessionRevoked()

		resetSessionRevocation()
		expect(isSessionRevoked()).toBe(false)

		recordSessionRevoked()
		expect(listener).toHaveBeenCalledTimes(2)
	})
})
