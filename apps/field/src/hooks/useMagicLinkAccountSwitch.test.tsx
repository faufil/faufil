// "Changer de compte": refused during tracking or a Sortie en solo, otherwise
// the current session ends through the normal sign-out.
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

const mockSignOut = jest.fn()
const mockIsFieldActivityInProgress = jest.fn()

jest.mock('./useSignOut', () => ({ useSignOut: () => mockSignOut }))
jest.mock('../lib/join-link-server', () => ({
	isFieldActivityInProgress: () => mockIsFieldActivityInProgress(),
}))

import { useMagicLinkAccountSwitch } from './useMagicLinkAccountSwitch'

let latest: ReturnType<typeof useMagicLinkAccountSwitch>
const handoff = { hold: jest.fn(), accept: jest.fn(), abandon: jest.fn() }

function Probe() {
	latest = useMagicLinkAccountSwitch(handoff)
	return null
}

async function renderAndConfirm() {
	await act(async () => {
		TestRenderer.create(createElement(Probe))
	})
	await act(async () => {
		await latest.confirm()
	})
}

beforeEach(() => {
	jest.clearAllMocks()
	mockSignOut.mockResolvedValue(undefined)
	mockIsFieldActivityInProgress.mockResolvedValue(false)
})

describe('useMagicLinkAccountSwitch', () => {
	it('signs out when nothing is running', async () => {
		await renderAndConfirm()

		expect(mockSignOut).toHaveBeenCalledTimes(1)
		expect(handoff.hold.mock.invocationCallOrder[0]).toBeLessThan(
			mockSignOut.mock.invocationCallOrder[0],
		)
		expect(handoff.accept).toHaveBeenCalledTimes(1)
		expect(handoff.abandon).not.toHaveBeenCalled()
		expect(latest.failure).toBeNull()
	})

	it('refuses during tracking or a Sortie en solo, and keeps the session', async () => {
		mockIsFieldActivityInProgress.mockResolvedValue(true)

		await renderAndConfirm()

		expect(mockSignOut).not.toHaveBeenCalled()
		expect(handoff.hold).not.toHaveBeenCalled()
		expect(latest.failure).toBe('activity')
	})

	it('reports a failed sign-out', async () => {
		mockSignOut.mockRejectedValue(new Error('keychain'))

		await renderAndConfirm()

		expect(latest.failure).toBe('sign-out')
		expect(handoff.abandon).toHaveBeenCalledTimes(1)
		expect(handoff.accept).not.toHaveBeenCalled()
		expect(latest.checking).toBe(false)
	})
})
