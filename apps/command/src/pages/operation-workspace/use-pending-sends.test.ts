import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { ThreadTarget } from './messages-panel-helpers'
import { usePendingSends } from './use-pending-sends'

const TWINGO: ThreadTarget = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}
const QUOTE = { id: 'm1', author: 'Log · Robert', text: 'On fait demi-tour ?' }

function setup(sendAsync = vi.fn().mockResolvedValue(undefined)) {
	const hook = renderHook(() => usePendingSends({ operationId: 'op', sendAsync, onSent: vi.fn() }))
	return { ...hook, sendAsync }
}

describe('usePendingSends, reply to a message', () => {
	it('sends the quoted message id to the open fil', async () => {
		const { result, sendAsync } = setup()
		act(() => result.current.sendMessage(TWINGO, { text: 'Oui', urgent: false, quote: QUOTE }))
		await waitFor(() => expect(sendAsync).toHaveBeenCalled())
		expect(sendAsync.mock.calls[0]?.[0]).toMatchObject({
			operationId: 'op',
			targetType: 'asset',
			targetAssetId: 'asset-1',
			text: 'Oui',
			replyToMessageId: 'm1',
		})
	})

	it('sends no reply id without a quote', async () => {
		const { result, sendAsync } = setup()
		act(() => result.current.sendMessage(TWINGO, { text: 'RAS', urgent: false, quote: null }))
		await waitFor(() => expect(sendAsync).toHaveBeenCalled())
		expect(sendAsync.mock.calls[0]?.[0].replyToMessageId).toBeUndefined()
	})

	it('keeps the quote after a failure, and « Réessayer » sends it again under the same id', async () => {
		const { result, sendAsync } = setup(
			vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue(undefined),
		)
		act(() => result.current.sendMessage(TWINGO, { text: 'Oui', urgent: true, quote: QUOTE }))
		await waitFor(() => expect(result.current.pendingSends[0]?.status).toBe('failed'))
		expect(result.current.pendingSends[0]?.quote).toEqual(QUOTE)

		act(() => result.current.retryPendingSend(result.current.pendingSends[0]?.localId ?? ''))
		await waitFor(() => expect(sendAsync).toHaveBeenCalledTimes(2))
		const [first, second] = sendAsync.mock.calls.map((call) => call[0])
		expect(second).toMatchObject({ text: 'Oui', urgent: true, replyToMessageId: 'm1' })
		// The same Message id: a first send that did land is returned, not written twice.
		expect(second.id).toBe(first.id)
	})
})
