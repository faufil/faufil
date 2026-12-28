import { describe, expect, it } from 'vitest'

import {
	cleanHiddenImportBatchIds,
	loadHiddenImportBatchIds,
	persistHiddenImportBatchIds,
} from './import-batch-preferences'

function createMemoryStorage() {
	const store = new Map<string, string>()
	return {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value)
		},
	}
}

describe('import batch hidden-lot preferences', () => {
	it('defaults to empty when nothing has been stored yet', () => {
		expect(loadHiddenImportBatchIds(createMemoryStorage(), 'user-1', 'op-1')).toEqual([])
	})

	it('persists and reloads hidden lot ids', () => {
		const storage = createMemoryStorage()
		persistHiddenImportBatchIds(storage, 'user-1', 'op-1', ['batch-a'])
		expect(loadHiddenImportBatchIds(storage, 'user-1', 'op-1')).toEqual(['batch-a'])
	})

	it('scopes state by both user id and Operation id — no cross-account or cross-Operation leak', () => {
		const storage = createMemoryStorage()
		persistHiddenImportBatchIds(storage, 'user-1', 'op-1', ['batch-a'])
		expect(loadHiddenImportBatchIds(storage, 'user-2', 'op-1')).toEqual([])
		expect(loadHiddenImportBatchIds(storage, 'user-1', 'op-2')).toEqual([])
	})

	it('ignores a corrupted value under the key', () => {
		const storage = createMemoryStorage()
		storage.setItem('faufil-import-batches-hidden-user-1-op-1', 'not json')
		expect(loadHiddenImportBatchIds(storage, 'user-1', 'op-1')).toEqual([])
	})

	it('drops ids the catalog no longer carries, returns the same reference otherwise', () => {
		const hidden = ['batch-a', 'batch-b']
		const cleaned = cleanHiddenImportBatchIds(hidden, new Set(['batch-a']))
		expect(cleaned).toEqual(['batch-a'])

		const unchanged = cleanHiddenImportBatchIds(hidden, new Set(['batch-a', 'batch-b']))
		expect(unchanged).toBe(hidden)
	})
})
