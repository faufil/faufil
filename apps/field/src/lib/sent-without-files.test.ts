import AsyncStorage from '@react-native-async-storage/async-storage'

jest.mock('@react-native-async-storage/async-storage', () => {
	let store: Record<string, string> = {}
	return {
		__esModule: true,
		default: {
			getItem: jest.fn((key: string) => Promise.resolve(store[key] ?? null)),
			setItem: jest.fn((key: string, value: string) => {
				store[key] = value
				return Promise.resolve()
			}),
			__clear: () => {
				store = {}
			},
		},
	}
})

const mockedStorage = AsyncStorage as unknown as { setItem: jest.Mock; __clear: () => void }

import {
	loadSentWithoutFiles,
	readSentWithoutFiles,
	recordSentWithoutFiles,
	resetSentWithoutFiles,
} from './sent-without-files'

beforeEach(() => {
	mockedStorage.__clear()
	resetSentWithoutFiles()
})

describe('notes of messages sent without a file', () => {
	it('survives a restart', async () => {
		await recordSentWithoutFiles('m1', ['image'])

		resetSentWithoutFiles() // the process dies, the disk stays
		await loadSentWithoutFiles()

		expect(readSentWithoutFiles()).toEqual({ m1: ['image'] })
	})

	it('keeps the notes already on disk when the first one of a session is recorded', async () => {
		await recordSentWithoutFiles('m1', ['image'])
		resetSentWithoutFiles()

		await recordSentWithoutFiles('m2', ['pdf'])

		expect(readSentWithoutFiles()).toEqual({ m1: ['image'], m2: ['pdf'] })
	})

	it('records nothing for a message that left with all its files', async () => {
		mockedStorage.setItem.mockClear()
		await recordSentWithoutFiles('m1', [])
		expect(readSentWithoutFiles()).toEqual({})
		expect(mockedStorage.setItem).not.toHaveBeenCalled()
	})

	it('drops the oldest notes past 200', async () => {
		for (let index = 0; index < 201; index += 1) {
			await recordSentWithoutFiles(`m${index}`, ['image'])
		}
		const notes = readSentWithoutFiles()
		expect(Object.keys(notes)).toHaveLength(200)
		expect(notes.m0).toBeUndefined()
		expect(notes.m200).toEqual(['image'])
	})
})
