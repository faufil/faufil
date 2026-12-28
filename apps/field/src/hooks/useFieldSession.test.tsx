import { createElement } from 'react'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

const mockUseSession = jest.fn()
const mockGetCachedSession = jest.fn()
const mockClearFieldSessionCache = jest.fn().mockResolvedValue(undefined)

jest.mock('../lib/auth-client', () => ({
	useAuthClient: () => ({ useSession: mockUseSession }),
	getAuthToken: () => 'tok',
	getCachedSession: () => mockGetCachedSession(),
	clearFieldSessionCache: () => mockClearFieldSessionCache(),
}))

import { useFieldSession } from './useFieldSession'

function Probe() {
	const result = useFieldSession()
	return createElement(Text, null, JSON.stringify(result))
}

function renderProbe() {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(Probe))
	})
	return renderer
}

function readProbe(renderer: TestRenderer.ReactTestRenderer): unknown {
	return JSON.parse(renderer.root.findByType(Text).props.children as string)
}

beforeEach(() => {
	jest.clearAllMocks()
	mockGetCachedSession.mockReturnValue(null)
})

describe('useFieldSession', () => {
	it('shows the live session when there is one', () => {
		mockUseSession.mockReturnValue({ data: { user: { id: 'u1' } }, isPending: false, error: null })
		const renderer = renderProbe()
		expect(readProbe(renderer)).toEqual({
			session: { user: { id: 'u1' } },
			source: 'live',
			isPending: false,
		})
	})

	it('shows the cached session instead of spinning while the live check is pending', () => {
		mockGetCachedSession.mockReturnValue({ user: { id: 'cached' } })
		mockUseSession.mockReturnValue({ data: null, isPending: true, error: null })
		const renderer = renderProbe()
		expect(readProbe(renderer)).toEqual({
			session: { user: { id: 'cached' } },
			source: 'cached',
			isPending: false,
		})
	})

	it('reports isPending only when truly nothing is known yet', () => {
		mockUseSession.mockReturnValue({ data: null, isPending: true, error: null })
		const renderer = renderProbe()
		expect(readProbe(renderer)).toEqual({ session: null, source: 'none', isPending: true })
	})

	it('clears the cache on a 401 and stops showing it', () => {
		mockGetCachedSession.mockReturnValue({ user: { id: 'cached' } })
		mockUseSession.mockReturnValue({ data: null, isPending: false, error: { status: 401 } })
		const renderer = renderProbe()
		expect(mockClearFieldSessionCache).toHaveBeenCalledTimes(1)
		expect(readProbe(renderer)).toEqual({ session: null, source: 'none', isPending: false })
	})

	it('keeps the cached session on a timeout — no HTTP status at all — and never clears it', () => {
		mockGetCachedSession.mockReturnValue({ user: { id: 'cached' } })
		mockUseSession.mockReturnValue({ data: null, isPending: false, error: {} })
		const renderer = renderProbe()
		expect(readProbe(renderer)).toEqual({
			session: { user: { id: 'cached' } },
			source: 'cached',
			isPending: false,
		})
		expect(mockClearFieldSessionCache).not.toHaveBeenCalled()
	})

	it('keeps the cached session on a 5xx and never clears it', () => {
		mockGetCachedSession.mockReturnValue({ user: { id: 'cached' } })
		mockUseSession.mockReturnValue({ data: null, isPending: false, error: { status: 503 } })
		const renderer = renderProbe()
		expect(readProbe(renderer)).toEqual({
			session: { user: { id: 'cached' } },
			source: 'cached',
			isPending: false,
		})
		expect(mockClearFieldSessionCache).not.toHaveBeenCalled()
	})
})
