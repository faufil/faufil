import { isNoAssetAnswered } from './no-asset'

describe('isNoAssetAnswered', () => {
	const appStartedAt = 1_000
	const answered = { status: 'success' as const, dataUpdatedAt: 2_000, data: null }

	it('hides the buttons once the server answered « no Moyen » since the app opened', () => {
		expect(isNoAssetAnswered(answered, false, appStartedAt)).toBe(true)
	})

	it('keeps them before the first answer', () => {
		const pending = { status: 'pending' as const, dataUpdatedAt: 0, data: undefined }
		expect(isNoAssetAnswered(pending, false, appStartedAt)).toBe(false)
	})

	it('keeps them after a failed read, even over an earlier « no Moyen »', () => {
		expect(isNoAssetAnswered({ ...answered, status: 'error' }, false, appStartedAt)).toBe(false)
	})

	it('keeps them when the « no Moyen » comes from the cache restored at launch', () => {
		expect(isNoAssetAnswered({ ...answered, dataUpdatedAt: 500 }, false, appStartedAt)).toBe(false)
	})

	it('keeps them while an Assignment kept on the phone counts as held', () => {
		expect(isNoAssetAnswered(answered, true, appStartedAt)).toBe(false)
	})

	it('keeps them when the server answered with a Moyen', () => {
		const held = { ...answered, data: { assetId: 'a-1' } }
		expect(isNoAssetAnswered(held, false, appStartedAt)).toBe(false)
	})
})
