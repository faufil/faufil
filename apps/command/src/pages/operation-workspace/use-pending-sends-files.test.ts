import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { DraftFile } from './message-attachments'
import type { ThreadTarget } from './messages-panel-helpers'
import { usePendingSends } from './use-pending-sends'

const TWINGO: ThreadTarget = {
	targetType: 'asset',
	targetOrganizationId: null,
	targetTeamId: null,
	targetAssetId: 'asset-1',
}

function draftFile(id: string, size = 100): DraftFile {
	return { id, file: new File([new Uint8Array(size)], `${id}.png`, { type: 'image/png' }) }
}

function deferred() {
	let resolve!: () => void
	let reject!: (error: unknown) => void
	const promise = new Promise<void>((res, rej) => {
		resolve = res
		reject = rej
	})
	return { promise, resolve, reject }
}

function setup(options: {
	sendAsync?: ReturnType<typeof vi.fn>
	upload?: ReturnType<typeof vi.fn>
}) {
	const sendAsync = options.sendAsync ?? vi.fn().mockResolvedValue(undefined)
	const upload = options.upload ?? vi.fn().mockResolvedValue(undefined)
	const onCancelled = vi.fn()
	const hook = renderHook(() =>
		usePendingSends({ operationId: 'op', sendAsync, upload, onSent: vi.fn(), onCancelled }),
	)
	return { ...hook, sendAsync, upload, onCancelled }
}

describe('usePendingSends, files', () => {
	it('uploads every file to the fil it was written for, then joins their ids', async () => {
		const { result, sendAsync, upload } = setup({})
		const files = [draftFile('f1'), draftFile('f2')]
		act(() => result.current.sendMessage(TWINGO, { text: '', urgent: false, quote: null, files }))
		await waitFor(() => expect(sendAsync).toHaveBeenCalled())
		expect(upload.mock.calls.map((call) => call[0].id)).toEqual(['f1', 'f2'])
		expect(upload.mock.calls[0]?.[0]).toMatchObject({
			operationId: 'op',
			target: { targetType: 'asset', targetAssetId: 'asset-1' },
		})
		expect(sendAsync.mock.calls[0]?.[0]).toMatchObject({
			targetAssetId: 'asset-1',
			attachmentIds: ['f1', 'f2'],
		})
	})

	it('shows the share of bytes uploaded', async () => {
		const second = deferred()
		const upload = vi
			.fn()
			.mockImplementationOnce(async () => undefined)
			.mockImplementationOnce(async (_input, options) => {
				options.onProgress(50)
				return second.promise
			})
		const { result } = setup({ upload })
		const files = [draftFile('f1', 100), draftFile('f2', 100)]
		act(() => result.current.sendMessage(TWINGO, { text: '', urgent: false, quote: null, files }))
		await waitFor(() => expect(result.current.pendingSends[0]?.progress).toBe(0.75))
		expect(result.current.pendingSends[0]?.status).toBe('uploading')
		await act(async () => second.resolve())
	})

	it('« Réessayer » after a cut sends only the files that did not arrive', async () => {
		const upload = vi
			.fn()
			.mockResolvedValueOnce(undefined)
			.mockRejectedValueOnce(new Error('NETWORK'))
			.mockResolvedValue(undefined)
		const { result, sendAsync } = setup({ upload })
		const files = [draftFile('f1'), draftFile('f2')]
		act(() =>
			result.current.sendMessage(TWINGO, { text: 'Plan', urgent: false, quote: null, files }),
		)
		await waitFor(() => expect(result.current.pendingSends[0]?.status).toBe('failed'))
		expect(sendAsync).not.toHaveBeenCalled()

		act(() => result.current.retryPendingSend(result.current.pendingSends[0]?.localId ?? ''))
		await waitFor(() => expect(sendAsync).toHaveBeenCalledTimes(1))
		expect(upload.mock.calls.map((call) => call[0].id)).toEqual(['f1', 'f2', 'f2'])
		expect(sendAsync.mock.calls[0]?.[0].attachmentIds).toEqual(['f1', 'f2'])
	})

	it('« Annuler » stops the upload, sends no Message and hands the text and files back', async () => {
		const pending = deferred()
		const upload = vi.fn().mockImplementation((_input, options) => {
			options.signal.addEventListener('abort', () =>
				pending.reject(new DOMException('Aborted', 'AbortError')),
			)
			return pending.promise
		})
		const { result, sendAsync, onCancelled } = setup({ upload })
		const files = [draftFile('f1')]
		act(() =>
			result.current.sendMessage(TWINGO, { text: 'Plan', urgent: false, quote: null, files }),
		)
		await waitFor(() => expect(upload).toHaveBeenCalled())

		act(() => result.current.cancelPendingSend(result.current.pendingSends[0]?.localId ?? ''))
		await act(async () => pending.promise.catch(() => undefined))
		expect(result.current.pendingSends).toHaveLength(0)
		expect(sendAsync).not.toHaveBeenCalled()
		expect(onCancelled.mock.calls[0]?.[0]).toMatchObject({ text: 'Plan', target: TWINGO, files })
	})
})
