import TestRenderer, { act } from 'react-test-renderer'

// A join link that names another server. Same mock setup as
// useOperationJoinLinkDeepLink.test.tsx, duplicated because each mock is scoped to its file.
let mockInitialUrl: string | null = null

jest.mock('react-native/Libraries/Linking/Linking', () => ({
	default: {
		getInitialURL: () => Promise.resolve(mockInitialUrl),
		addEventListener: () => ({ remove: () => {} }),
	},
}))

const mockPersist = jest.fn()
jest.mock('../lib/pending-join-link', () => ({
	persistPendingJoinLink: (...args: unknown[]) => mockPersist(...args),
}))
const mockProfile = { profile: { apiUrl: 'https://api.faufil.app' } }
jest.mock('../lib/server-profile', () => ({ useServerProfile: () => mockProfile }))

import type { PendingJoinLink } from '../lib/pending-join-link'
import { useOperationJoinLinkDeepLink } from './useOperationJoinLinkDeepLink'

const OTHER = 'https%3A%2F%2Fapi.secours-du-val.example'
let hookResult: ReturnType<typeof useOperationJoinLinkDeepLink>
let initial: PendingJoinLink | null = null

function Probe() {
	hookResult = useOperationJoinLinkDeepLink(initial)
	return null
}

async function renderProbe() {
	await act(async () => {
		TestRenderer.create(<Probe />)
	})
}

const fetchSpy = jest.fn()
beforeEach(() => {
	mockInitialUrl = null
	initial = null
	mockProfile.profile.apiUrl = 'https://api.faufil.app'
	mockPersist.mockClear()
	fetchSpy.mockClear()
	global.fetch = fetchSpy
})

describe('useOperationJoinLinkDeepLink with a server address', () => {
	it('asks to confirm another server, without any request to it', async () => {
		mockInitialUrl = `https://field.faufil.org/join?id=abc&#server=${OTHER}`
		await renderProbe()
		expect(hookResult.joinLinkId).toBeNull()
		expect(hookResult.serverSwitch?.server.host).toBe('api.secours-du-val.example')
		expect(hookResult.serverSwitch?.link).toEqual({
			joinLinkId: 'abc',
			serverUrl: 'https://api.secours-du-val.example',
		})
		expect(mockPersist).toHaveBeenCalledWith(hookResult.serverSwitch?.link)
		expect(fetchSpy).not.toHaveBeenCalled()
	})

	it('goes straight to the join when the address is the active server', async () => {
		mockProfile.profile.apiUrl = 'https://API.secours-du-val.example'
		mockInitialUrl = `https://field.faufil.org/join?id=abc&#server=${OTHER}`
		await renderProbe()
		expect(hookResult.joinLinkId).toBe('abc')
		expect(hookResult.serverSwitch).toBeNull()
	})

	it.each([
		['public http', 'http%3A%2F%2Fapi.secours-du-val.example'],
		['user info', 'https%3A%2F%2Fa%40b.example'],
		['a path', 'https%3A%2F%2Fa.example%2Fapi'],
	])('refuses %s as an invalid link', async (_label, server) => {
		mockInitialUrl = `faufil://join?id=abc&#server=${server}`
		await renderProbe()
		expect(hookResult.linkError).toEqual({ family: 'malformed-link' })
		expect(hookResult.joinLinkId).toBeNull()
		expect(hookResult.serverSwitch).toBeNull()
		expect(mockPersist).not.toHaveBeenCalled()
	})

	it('finds the Operation and the server again after a restart', async () => {
		initial = { joinLinkId: 'abc', serverUrl: 'https://api.secours-du-val.example' }
		await renderProbe()
		expect(hookResult.serverSwitch?.link).toEqual(initial)
	})

	it('forgets the link on cancel', async () => {
		mockInitialUrl = `https://field.faufil.org/join?id=abc&#server=${OTHER}`
		await renderProbe()
		await act(async () => hookResult.clear())
		expect(hookResult.serverSwitch).toBeNull()
		expect(mockPersist).toHaveBeenLastCalledWith(null)
	})
})
