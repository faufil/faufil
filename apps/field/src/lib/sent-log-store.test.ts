const mockStore = new Map<string, string>()

jest.mock('@react-native-async-storage/async-storage', () => ({
	__esModule: true,
	default: {
		getItem: async (key: string) => mockStore.get(key) ?? null,
		setItem: async (key: string, value: string) => {
			mockStore.set(key, value)
		},
		removeItem: async (key: string) => {
			mockStore.delete(key)
		},
	},
}))

let mockConnectivity: () => Promise<unknown> = async () => ({ online: true, transport: 'wifi' })
jest.mock('./connectivity', () => ({
	readConnectivity: () => mockConnectivity(),
}))

import { readSentLog, recordDelivered, resetSentLogState } from './sent-log-store'

const KEY = 'faufil-field-sent-log'

function stored(): Array<{ id: string }> {
	const raw = mockStore.get(KEY)
	return raw ? (JSON.parse(raw) as Array<{ id: string }>) : []
}

// What the local wipe does to this store: the stored key goes, then the memory.
function wipe(): void {
	mockStore.delete(KEY)
	resetSentLogState()
}

beforeEach(() => {
	mockStore.clear()
	mockConnectivity = async () => ({ online: true, transport: 'wifi' })
	resetSentLogState()
})

describe('sent log and the local wipe', () => {
	it('keeps only the records made after the wipe', async () => {
		await recordDelivered({ id: 'before', operationId: 'op-1', kind: 'message-send', text: 'old' })
		wipe()
		await recordDelivered({ id: 'after', operationId: 'op-2', kind: 'poi-create' })

		expect(stored().map((record) => record.id)).toEqual(['after'])
		expect(readSentLog().map((record) => record.id)).toEqual(['after'])
	})

	it('drops a record still waiting for connectivity when the wipe runs', async () => {
		let answer: (state: unknown) => void = () => undefined
		mockConnectivity = () =>
			new Promise((resolve) => {
				answer = resolve
			})

		const pending = recordDelivered({
			id: 'late',
			operationId: 'op-1',
			kind: 'message-send',
			text: 'x',
		})
		wipe()
		answer({ online: true, transport: 'cellular' })
		await pending

		expect(mockStore.has(KEY)).toBe(false)
		expect(readSentLog()).toEqual([])
	})
})
