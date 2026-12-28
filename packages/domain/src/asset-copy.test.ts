import { describe, expect, it } from 'vitest'

import { ASSET_COPY_MAX, assetCopyInputSchema, assetCopyNameKey } from './asset-copy'

describe('assetCopyNameKey', () => {
	it('ignores case, accents and surrounding spaces', () => {
		expect(assetCopyNameKey(' Équipe Nord ')).toBe(assetCopyNameKey('equipe nord'))
		expect(assetCopyNameKey('VSAV 1')).toBe('vsav 1')
	})

	it('keeps different names apart', () => {
		expect(assetCopyNameKey('VSAV 1')).not.toBe(assetCopyNameKey('VSAV 2'))
	})
})

describe('assetCopyInputSchema', () => {
	const base = {
		operationId: crypto.randomUUID(),
		organizationId: crypto.randomUUID(),
		sourceOperationId: crypto.randomUUID(),
	}

	it('refuses an empty selection and more than the limit', () => {
		expect(assetCopyInputSchema.safeParse({ ...base, assetIds: [] }).success).toBe(false)
		const tooMany = Array.from({ length: ASSET_COPY_MAX + 1 }, () => crypto.randomUUID())
		expect(assetCopyInputSchema.safeParse({ ...base, assetIds: tooMany }).success).toBe(false)
	})

	it('accepts up to the limit', () => {
		const ids = Array.from({ length: ASSET_COPY_MAX }, () => crypto.randomUUID())
		expect(assetCopyInputSchema.safeParse({ ...base, assetIds: ids }).success).toBe(true)
	})
})
