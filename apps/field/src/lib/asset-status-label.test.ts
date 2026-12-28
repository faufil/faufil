import { resolveAssetStatusLabel } from './asset-status-label'

function createTranslator(dictionary: Record<string, string>) {
	return (key: string) => dictionary[key] ?? key
}

describe('resolveAssetStatusLabel', () => {
	it('translates a not-customized (null label) status via its code', () => {
		const t = createTranslator({ 'assets.statusDefaults.active': 'Active' })
		expect(resolveAssetStatusLabel(t, { label: null, code: 'active' })).toBe('Active')
	})

	it('renders an explicit label verbatim, authoritative over the code translation', () => {
		// The bug this fixes: a customized "Sur l'air" on code=active must win over
		// the `assets.statusDefaults.active` translation, not lose to it.
		const t = createTranslator({ 'assets.statusDefaults.active': 'Active' })
		expect(resolveAssetStatusLabel(t, { label: "Sur l'air", code: 'active' })).toBe("Sur l'air")
	})

	it('renders an explicit label verbatim even for a codeless custom status', () => {
		const t = createTranslator({ 'assets.statusDefaults.active': 'Active' })
		expect(resolveAssetStatusLabel(t, { label: 'Sur zone', code: null })).toBe('Sur zone')
	})

	it('renders the current display language for a not-customized status, not the seeded language', () => {
		const t = createTranslator({ 'assets.statusDefaults.active': 'Actif' })
		expect(resolveAssetStatusLabel(t, { label: null, code: 'active' })).toBe('Actif')
	})

	it('surfaces the i18n key when a not-customized status has no translation', () => {
		// No verbatim label to fall back to — i18next returns the key itself.
		const t = createTranslator({})
		expect(resolveAssetStatusLabel(t, { label: null, code: 'active' })).toBe(
			'assets.statusDefaults.active',
		)
	})
})
