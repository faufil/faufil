import { pauseAsset } from './pause-now'

const STATUSES = [
	{ id: 'st-available', code: 'available' as const },
	{ id: 'st-active', code: 'active' as const },
	{ id: 'st-unavailable', code: 'unavailable' as const },
	// A from-scratch custom status carries no code — must be skipped by the find.
	{ id: 'st-custom', code: null },
]

// The one door "Me mettre en pause" and "Arrêter Faufil"
// both call. Isolated from React/tRPC/the outbox so the ordering guarantee (cut before
// queue, queue never awaited) is provable without a device — same precedent as
// leave-operation.test.ts for handleLeaveOperation.
describe('pauseAsset', () => {
	it('cuts emission then queues the unavailable status write, in that order', () => {
		const calls: string[] = []
		const cutEmissionNow = jest.fn(() => {
			calls.push('cut')
		})
		const submitStatus = jest.fn(() => {
			calls.push('submit')
		})

		const result = pauseAsset({
			statuses: STATUSES,
			operationId: 'op-1',
			cutEmissionNow,
			submitStatus,
		})

		expect(result).toBe(true)
		expect(calls).toEqual(['cut', 'submit'])
	})

	it('submits an asset-set-status entry targeting the unavailable status id', () => {
		const submitStatus = jest.fn()

		pauseAsset({
			statuses: STATUSES,
			operationId: 'op-1',
			cutEmissionNow: jest.fn(),
			submitStatus,
		})

		expect(submitStatus).toHaveBeenCalledTimes(1)
		expect(submitStatus).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'asset-set-status',
				operationId: 'op-1',
				statusId: 'st-unavailable',
				status: 'pending',
				attempts: 0,
			}),
		)
	})

	it('is a no-op when the operation has no unavailable status defined', () => {
		const withoutUnavailable = STATUSES.filter((status) => status.code !== 'unavailable')
		const cutEmissionNow = jest.fn()
		const submitStatus = jest.fn()

		const result = pauseAsset({
			statuses: withoutUnavailable,
			operationId: 'op-1',
			cutEmissionNow,
			submitStatus,
		})

		expect(result).toBe(false)
		expect(cutEmissionNow).not.toHaveBeenCalled()
		expect(submitStatus).not.toHaveBeenCalled()
	})

	it('is a no-op when the status list is not loaded yet', () => {
		const cutEmissionNow = jest.fn()
		const submitStatus = jest.fn()

		const result = pauseAsset({
			statuses: undefined,
			operationId: 'op-1',
			cutEmissionNow,
			submitStatus,
		})

		expect(result).toBe(false)
		expect(cutEmissionNow).not.toHaveBeenCalled()
		expect(submitStatus).not.toHaveBeenCalled()
	})
})
