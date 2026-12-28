import { withTimeoutFallback } from './with-timeout'

function neverSettling<T>(): Promise<T> {
	return new Promise<T>(() => {})
}

describe('withTimeoutFallback', () => {
	it('passes a value straight through when the promise settles before the timeout', async () => {
		const onFailure = jest.fn()

		const result = await withTimeoutFallback(Promise.resolve('value'), 50, 'fallback', onFailure)

		expect(result).toBe('value')
		expect(onFailure).not.toHaveBeenCalled()
	})

	// The bug itself: a bootstrap read (Keychain/AsyncStorage) that never
	// settles must not strand the caller forever — it has to be abandoned
	// after a bounded delay.
	it('resolves with the fallback once the timeout elapses on a read that never settles', async () => {
		const onFailure = jest.fn()

		const result = await withTimeoutFallback(neverSettling<string>(), 10, 'fallback', onFailure)

		expect(result).toBe('fallback')
		expect(onFailure).toHaveBeenCalledTimes(1)
		expect(onFailure).toHaveBeenCalledWith(expect.any(Error), true)
		expect(onFailure.mock.calls[0][0].message).toBe('timed out after 10 ms')
	})

	it('resolves with the fallback, not a rejection, when the promise rejects', async () => {
		const onFailure = jest.fn()
		const reason = new Error('storage unavailable')

		const result = await withTimeoutFallback(Promise.reject(reason), 50, 'fallback', onFailure)

		expect(result).toBe('fallback')
		expect(onFailure).toHaveBeenCalledWith(reason, false)
	})

	it('does not fire the fallback once the promise has already resolved before the timeout', async () => {
		const onFailure = jest.fn()

		const result = await withTimeoutFallback(Promise.resolve('value'), 10, 'fallback', onFailure)
		await new Promise((resolve) => setTimeout(resolve, 30))

		expect(result).toBe('value')
		expect(onFailure).not.toHaveBeenCalled()
	})

	// The loser of the race (a late rejection arriving after the timeout has
	// already resolved with the fallback) must not escape as an unhandled
	// promise rejection — regressing this would reintroduce noisy/crashing
	// behaviour in environments that treat those as fatal.
	it('swallows a late rejection from a promise abandoned by the timeout', async () => {
		const onFailure = jest.fn()
		let rejectLate!: (reason: unknown) => void
		const late = new Promise<string>((_resolve, reject) => {
			rejectLate = reject
		})

		const result = await withTimeoutFallback(late, 10, 'fallback', onFailure)
		rejectLate(new Error('too late'))
		await new Promise((resolve) => setTimeout(resolve, 10))

		expect(result).toBe('fallback')
	})
})
