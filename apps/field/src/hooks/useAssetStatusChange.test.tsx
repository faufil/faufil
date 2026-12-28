import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { OutboxEntry } from '../lib/poi-outbox'
import { genericFailureMessageKey, queuedFeedbackKey } from '../lib/poi-outbox-drain'
import { useAssetStatusChange } from './useAssetStatusChange'
import type { FieldOutboxApi, SubmitOutcome } from './useFieldOutbox'

const i18n = createI18nInstance('fr')

const statuses = [
	{ id: 'status-available', code: 'available' as const },
	{ id: 'status-unavailable', code: 'unavailable' as const },
]

function makeOutbox(submit: (entry: OutboxEntry) => Promise<SubmitOutcome>): FieldOutboxApi {
	return {
		entries: [],
		enqueue: jest.fn(async () => true),
		cancel: jest.fn(async () => true),
		dismiss: jest.fn(async () => {}),
		retry: jest.fn(async () => {}),
		drain: jest.fn(async () => {}),
		submit: jest.fn(submit),
		registerSending: jest.fn(async () => ({ accepted: true })),
		discardSending: jest.fn(async () => {}),
		retrySending: jest.fn(async () => {}),
	}
}

function renderProbe(outbox: FieldOutboxApi, onPauseNow: () => void = jest.fn()) {
	let api!: ReturnType<typeof useAssetStatusChange>
	function Probe() {
		api = useAssetStatusChange({ operationId: 'op-1', statuses, outbox, onPauseNow })
		return null
	}
	act(() => {
		TestRenderer.create(createElement(I18nextProvider, { i18n }, createElement(Probe)))
	})
	return () => api
}

async function submit(api: () => ReturnType<typeof useAssetStatusChange>, statusId: string) {
	let outcome: string | undefined
	await act(async () => {
		outcome = await api().submitStatusById(statusId)
	})
	return outcome
}

describe('useAssetStatusChange', () => {
	it('submits an asset-set-status entry and shows no toast once sent', async () => {
		const outbox = makeOutbox(async () => ({ kind: 'sent' }))
		const api = renderProbe(outbox)

		expect(await submit(api, 'status-available')).toBe('sent')
		expect(outbox.submit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'asset-set-status',
				operationId: 'op-1',
				statusId: 'status-available',
				status: 'pending',
			}),
		)
		expect(api().toasts.current).toBeNull()
		expect(api().statusSubmitting).toBe(false)
	})

	it('shows the queued toast when the outbox accepts the write', async () => {
		const api = renderProbe(makeOutbox(async () => ({ kind: 'queued', accepted: true })))

		expect(await submit(api, 'status-available')).toBe('queued')
		expect(api().toasts.current).toMatchObject({
			tone: 'success',
			message: i18n.t(queuedFeedbackKey(true)),
		})
	})

	it('shows a refusal, not the queued toast, when the outbox is full', async () => {
		const api = renderProbe(makeOutbox(async () => ({ kind: 'queued', accepted: false })))

		expect(await submit(api, 'status-available')).toBe('queued-full')
		expect(api().toasts.current).toMatchObject({
			tone: 'warning',
			message: i18n.t(queuedFeedbackKey(false)),
		})
	})

	it('shows the failure toast when the server refused the write', async () => {
		const api = renderProbe(
			makeOutbox(async () => ({ kind: 'gave-up', messageKey: 'errors.forbidden' })),
		)

		expect(await submit(api, 'status-available')).toBe('gave-up')
		expect(api().toasts.current).toMatchObject({
			tone: 'warning',
			message: i18n.t(genericFailureMessageKey('errors.forbidden')),
		})
		act(() => api().dismissToast())
		expect(api().toasts.current).toBeNull()
	})

	it('calls onPauseNow before submitting « Indisponible »', async () => {
		const calls: string[] = []
		const onPauseNow = jest.fn(() => calls.push('pause'))
		const outbox = makeOutbox(async () => {
			calls.push('submit')
			return { kind: 'sent' }
		})
		const api = renderProbe(outbox, onPauseNow)

		await act(async () => {
			api().setStatusByCode('unavailable')
		})
		expect(calls).toEqual(['pause', 'submit'])
		expect(outbox.submit).toHaveBeenCalledWith(
			expect.objectContaining({ statusId: 'status-unavailable' }),
		)
	})

	it('does not call onPauseNow for any other status', async () => {
		const onPauseNow = jest.fn()
		const api = renderProbe(
			makeOutbox(async () => ({ kind: 'sent' })),
			onPauseNow,
		)

		await submit(api, 'status-available')
		expect(onPauseNow).not.toHaveBeenCalled()
	})
})
