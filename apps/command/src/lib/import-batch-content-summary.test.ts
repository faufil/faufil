import { describe, expect, it } from 'vitest'

import { formatImportBatchContentSummary } from './import-batch-content-summary'

// A minimal stand-in for i18next's `t`, pluralizing on `count` the same way
// the real fr/en resources do (_one/_other), so this test doesn't need a real
// i18next instance.
function fakeT(key: string, options?: Record<string, unknown>): string {
	const count = (options?.count as number) ?? 0
	if (key === 'workspace.imports.pointsCount') return count === 1 ? '1 point' : `${count} points`
	if (key === 'workspace.imports.zonesCount') return count === 1 ? '1 zone' : `${count} zones`
	throw new Error(`unexpected key ${key}`)
}

describe('formatImportBatchContentSummary', () => {
	it('joins both counts when both are non-zero', () => {
		expect(formatImportBatchContentSummary(fakeT, 214, 12)).toBe('214 points · 12 zones')
	})

	it('omits zones entirely when there are none (design: "38 points", never "38 points · 0 zones")', () => {
		expect(formatImportBatchContentSummary(fakeT, 38, 0)).toBe('38 points')
	})

	it('omits points entirely when there are none', () => {
		expect(formatImportBatchContentSummary(fakeT, 0, 9)).toBe('9 zones')
	})

	it('pluralizes a single point/zone correctly', () => {
		expect(formatImportBatchContentSummary(fakeT, 1, 1)).toBe('1 point · 1 zone')
	})
})
