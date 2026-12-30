import type { InAppAction } from './in-app-action'
import { type InAppActionDeps, runInAppAction } from './run-in-app-action'

const pressedAt = Date.parse('2026-12-28T10:00:00Z')

function action(overrides: Partial<InAppAction>): InAppAction {
	return { action: 'acknowledge', key: 'k', at: pressedAt, operationId: 'op-1', ...overrides }
}

function deps(overrides: Partial<InAppActionDeps> = {}) {
	return {
		openAlert: jest.fn(),
		openMap: jest.fn(),
		locateAlert: jest.fn(async () => undefined),
		acknowledge: jest.fn(
			async (): Promise<{ acknowledgedBy: string | null }> => ({
				acknowledgedBy: 'me',
			}),
		),
		userId: 'me',
		settleAlert: jest.fn(),
		currentDispatchId: jest.fn(async (): Promise<string | null> => 'd1'),
		submit: jest.fn(async () => undefined),
		say: jest.fn(),
		...overrides,
	}
}

describe('runInAppAction', () => {
	it('« Prendre en charge » opens the Alerte and takes it, the phone stops ringing for it', async () => {
		const d = deps()
		await runInAppAction(action({ alertId: 'a1', logEntryId: 'l1' }), 'op-1', d)
		expect(d.openAlert).toHaveBeenCalledWith('l1')
		expect(d.acknowledge).toHaveBeenCalledWith('a1')
		expect(d.settleAlert).toHaveBeenCalledWith('a1')
		expect(d.say).not.toHaveBeenCalled()
	})

	it('says the Alerte was already taken in charge by someone else', async () => {
		const d = deps({
			acknowledge: jest.fn(async () => ({ acknowledgedBy: 'someone-else' })),
		})
		await runInAppAction(action({ alertId: 'a1' }), 'op-1', d)
		expect(d.say).toHaveBeenCalledWith('field.notifications.answer.alertTaken')
	})

	it('without network, says to try again, as the Alerte sheet does', async () => {
		const d = deps({
			acknowledge: jest.fn(async () => Promise.reject(new TypeError('Network request failed'))),
		})
		await runInAppAction(action({ alertId: 'a1' }), 'op-1', d)
		expect(d.say).toHaveBeenCalledWith('field.alerts.actionFailed')
		expect(d.settleAlert).not.toHaveBeenCalled()
	})

	it('says a closed Alerte changed, without a technical error', async () => {
		const closed = Object.assign(new Error('Alert is already closed'), {
			data: { code: 'CONFLICT', httpStatus: 409 },
		})
		const d = deps({ acknowledge: jest.fn(async () => Promise.reject(closed)) })
		await runInAppAction(action({ alertId: 'a1' }), 'op-1', d)
		expect(d.say).toHaveBeenCalledWith('field.notifications.answer.alertChanged')
	})

	it('says the session expired instead of a changed Alerte', async () => {
		const expired = Object.assign(new Error('Unauthorized'), {
			data: { code: 'UNAUTHORIZED', httpStatus: 401 },
		})
		const d = deps({ acknowledge: jest.fn(async () => Promise.reject(expired)) })
		await runInAppAction(action({ alertId: 'a1' }), 'op-1', d)
		expect(d.say).toHaveBeenCalledWith('field.notifications.answer.signedOut')
	})

	it('« Je suis arrivé » without network marks nothing and says to try again', async () => {
		const d = deps({
			currentDispatchId: jest.fn(async () =>
				Promise.reject(new TypeError('Network request failed')),
			),
		})
		await runInAppAction(action({ action: 'arrived' }), 'op-1', d)
		expect(d.submit).not.toHaveBeenCalled()
		expect(d.say).toHaveBeenCalledWith('field.alerts.actionFailed')
	})

	it('« Je suis arrivé » marks the current trip arrived, dated at the press', async () => {
		const d = deps()
		await runInAppAction(action({ action: 'arrived' }), 'op-1', d)
		expect(d.openMap).toHaveBeenCalled()
		expect(d.submit).toHaveBeenCalledWith(
			expect.objectContaining({
				kind: 'poi-mark-arrived',
				poiAssignmentId: 'd1',
				operationId: 'op-1',
				createdAt: pressedAt,
			}),
		)
	})

	it('« Je suis arrivé » on a trip replaced since marks nothing and says so', async () => {
		const d = deps({ currentDispatchId: jest.fn(async () => 'd2') })
		await runInAppAction(action({ action: 'arrived', dispatchId: 'd1' }), 'op-1', d)
		expect(d.submit).not.toHaveBeenCalled()
		expect(d.say).toHaveBeenCalledWith('field.notifications.answer.destinationChanged')
	})

	it('« Carte » opens the map on the Alerte, « Itinéraire » on the trip', async () => {
		const d = deps()
		await runInAppAction(action({ action: 'map', alertId: 'a1' }), 'op-1', d)
		expect(d.openMap).toHaveBeenCalledTimes(1)
		expect(d.locateAlert).toHaveBeenCalledWith('a1')
		await runInAppAction(action({ action: 'route' }), 'op-1', d)
		expect(d.openMap).toHaveBeenCalledTimes(2)
		expect(d.locateAlert).toHaveBeenCalledTimes(1)
	})
})
