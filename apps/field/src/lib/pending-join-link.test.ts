// The pending join link keeps its server address, and still reads what an
// earlier version saved (the id alone).
const mockStore = new Map<string, string>()
jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: async (key: string) => mockStore.get(key) ?? null,
		setItem: async (key: string, value: string) => void mockStore.set(key, value),
		removeItem: async (key: string) => void mockStore.delete(key),
	},
}))

import { loadPendingJoinLink, persistPendingJoinLink } from './pending-join-link'

const KEY = 'faufil-field-pending-join-link-id'

beforeEach(() => mockStore.clear())

describe('pending join link', () => {
	it('keeps the server address with the id', async () => {
		const link = { joinLinkId: 'abc', serverUrl: 'https://api.secours-du-val.example' }
		await persistPendingJoinLink(link)
		expect(await loadPendingJoinLink()).toEqual(link)
	})

	it('reads an id saved by an earlier version, with no address', async () => {
		mockStore.set(KEY, '01890a5d-ac96-774b-bcce-b302099a8057')
		expect(await loadPendingJoinLink()).toEqual({
			joinLinkId: '01890a5d-ac96-774b-bcce-b302099a8057',
			serverUrl: null,
		})
	})

	it('forgets the link', async () => {
		await persistPendingJoinLink({ joinLinkId: 'abc', serverUrl: null })
		await persistPendingJoinLink(null)
		expect(await loadPendingJoinLink()).toBeNull()
	})

	it('ignores an unreadable value', async () => {
		mockStore.set(KEY, '{not json')
		expect(await loadPendingJoinLink()).toBeNull()
	})
})
