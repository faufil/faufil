import TestRenderer, { act } from 'react-test-renderer'

// What "Continuer" does on ServerSwitchScreen, in order.
const mockCalls: string[] = []
const mockActivity = jest.fn()
const mockFetchConfig = jest.fn()
const mockSetProfile = jest.fn((..._args: unknown[]) => mockCalls.push('setProfile'))

jest.mock('../lib/join-link-server', () => ({
	isFieldActivityInProgress: () => mockActivity(),
}))
jest.mock('../lib/instance-config-fetch', () => ({
	fetchInstanceConfigAt: (url: string) => {
		mockCalls.push(`fetch ${url}`)
		return mockFetchConfig(url)
	},
}))
jest.mock('../lib/pending-join-link', () => ({
	persistPendingJoinLink: async () => void mockCalls.push('persist'),
}))
jest.mock('../lib/server-profile', () => ({
	useServerProfile: () => ({ setProfile: mockSetProfile }),
}))
jest.mock('./useSignOut', () => ({
	useSignOut: () => async () => void mockCalls.push('signOut'),
}))

import { type ServerSwitchRequest, useJoinLinkServerSwitch } from './useJoinLinkServerSwitch'

const config = { webOrigin: 'https://secours-du-val.example', mapStyleUrl: null }
const request: ServerSwitchRequest = {
	link: { joinLinkId: 'abc', serverUrl: 'https://api.secours-du-val.example' },
	server: {
		profileId: 'custom',
		address: 'https://api.secours-du-val.example',
		apiUrl: 'https://api.secours-du-val.example',
		host: 'api.secours-du-val.example',
	},
}

let hook: ReturnType<typeof useJoinLinkServerSwitch>
let hasSession = true
function Probe() {
	hook = useJoinLinkServerSwitch(request, hasSession)
	return null
}

async function confirm() {
	await act(async () => {
		TestRenderer.create(<Probe />)
	})
	await act(async () => hook.confirm())
}

beforeEach(() => {
	mockCalls.length = 0
	hasSession = true
	mockActivity.mockResolvedValue(false)
	mockFetchConfig.mockResolvedValue({ ok: true, config })
	mockSetProfile.mockClear()
})

describe('useJoinLinkServerSwitch', () => {
	it('checks the server, signs out, keeps the link and switches profile', async () => {
		await confirm()
		expect(mockCalls).toEqual([
			'fetch https://api.secours-du-val.example',
			'signOut',
			'persist',
			'setProfile',
		])
		expect(mockSetProfile).toHaveBeenCalledWith(
			'custom',
			'https://api.secours-du-val.example',
			config,
			{ pendingJoinLink: request.link },
		)
		expect(hook.failure).toBeNull()
	})

	it('does not sign out when no session is open', async () => {
		hasSession = false
		await confirm()
		expect(mockCalls).not.toContain('signOut')
		expect(mockSetProfile).toHaveBeenCalled()
	})

	it('refuses while tracking or a Sortie en solo runs, with no request', async () => {
		mockActivity.mockResolvedValue(true)
		await confirm()
		expect(hook.failure).toBe('tracking')
		expect(mockCalls).toEqual([])
	})

	it.each([
		['unreachable', 'unreachable'],
		['not-navis', 'not-navis'],
		['invalid-address', 'unreachable'],
	])('keeps the server when the check says %s', async (reason, failure) => {
		mockFetchConfig.mockResolvedValue({ ok: false, reason })
		await confirm()
		expect(hook.failure).toBe(failure)
		expect(mockCalls).not.toContain('signOut')
		expect(mockSetProfile).not.toHaveBeenCalled()
	})
})
