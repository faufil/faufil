import { runLiaisonGatedAction } from './mutation-liaison-feedback'

const KEYS = { offline: 'offlineKey', failed: 'failedKey' }

describe('runLiaisonGatedAction', () => {
	it('shows the offline key and never invokes the mutation when the Liaison is lost', () => {
		const setFeedbackKey = jest.fn()
		const invoke = jest.fn()

		runLiaisonGatedAction(true, KEYS, setFeedbackKey, invoke)

		expect(invoke).not.toHaveBeenCalled()
		expect(setFeedbackKey).toHaveBeenLastCalledWith(KEYS.offline)
	})

	it('clears any previous feedback and invokes the mutation when the Liaison is established', () => {
		const setFeedbackKey = jest.fn()
		const invoke = jest.fn()

		runLiaisonGatedAction(false, KEYS, setFeedbackKey, invoke)

		expect(setFeedbackKey).toHaveBeenCalledWith(null)
		expect(invoke).toHaveBeenCalledTimes(1)
	})

	it('shows the failed key on a genuine server refusal', () => {
		const setFeedbackKey = jest.fn()
		runLiaisonGatedAction(false, KEYS, setFeedbackKey, (onError) => {
			// A refusal a real tRPC client surfaces this shape for (`data.httpStatus`/
			// `data.code`) — see poi-outbox-drain.ts's own `TrpcLikeError`.
			onError({ data: { httpStatus: 403, code: 'FORBIDDEN' } })
		})

		expect(setFeedbackKey).toHaveBeenLastCalledWith(KEYS.failed)
	})

	it('shows the offline key when the request never actually reached the server', () => {
		const setFeedbackKey = jest.fn()
		runLiaisonGatedAction(false, KEYS, setFeedbackKey, (onError) => {
			onError(new Error('Network request failed'))
		})

		expect(setFeedbackKey).toHaveBeenLastCalledWith(KEYS.offline)
	})
})
