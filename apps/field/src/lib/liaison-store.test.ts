import { resolveLiaison } from './liaison'
import {
	__resetLiaisonForTests,
	getLiaisonState,
	recordRequestFailed,
	recordRequestSucceeded,
	recordTransport,
	subscribeToLiaison,
} from './liaison-store'

const T0 = new Date('2026-08-11T12:00:00Z')
const at = (secondsOffset: number) => new Date(T0.getTime() + secondsOffset * 1000)

beforeEach(() => {
	__resetLiaisonForTests()
})

describe('liaison store', () => {
	it('starts established', () => {
		expect(getLiaisonState().status).toBe('established')
	})

	it('drops the verdict after two recorded failures', () => {
		recordRequestFailed(at(0))
		expect(getLiaisonState().status).toBe('established')

		recordRequestFailed(at(15))
		expect(getLiaisonState().status).toBe('lost')
		expect(getLiaisonState().changedAt).toEqual(at(15))
	})

	it('restores on a recorded success', () => {
		recordRequestFailed(at(0))
		recordRequestFailed(at(15))
		recordRequestSucceeded(at(20))

		expect(getLiaisonState().status).toBe('established')
	})

	it('drops immediately when the transport goes down', () => {
		recordTransport(false, at(5))

		expect(getLiaisonState().status).toBe('lost')
	})

	it('notifies subscribers on a change', () => {
		const listener = jest.fn()
		subscribeToLiaison(listener)

		recordRequestFailed(at(0))
		recordRequestFailed(at(15))

		expect(listener).toHaveBeenCalled()
	})

	// Fed by every GPS cadence in an Operation, so an unchanged verdict must cost
	// nothing: `reduceLiaison` returns the same object and the store skips the emit.
	it('does not notify when the verdict is unchanged', () => {
		recordRequestSucceeded(at(0))
		const listener = jest.fn()
		subscribeToLiaison(listener)

		recordRequestSucceeded(at(5))
		recordRequestSucceeded(at(10))

		expect(listener).not.toHaveBeenCalled()
	})

	it('stops notifying once unsubscribed', () => {
		const listener = jest.fn()
		const unsubscribe = subscribeToLiaison(listener)
		unsubscribe()

		recordTransport(false, at(5))

		expect(listener).not.toHaveBeenCalled()
	})

	// Outside an Operation nothing is sent, so a verdict earned from
	// request failures is a souvenir; only the transport is still being measured.
	it('projects to the transport alone outside an Operation', () => {
		recordRequestFailed(at(0))
		recordRequestFailed(at(15))

		expect(resolveLiaison(getLiaisonState(), true).status).toBe('lost')
		expect(resolveLiaison(getLiaisonState(), false).status).toBe('established')
	})
})
