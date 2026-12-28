import { dropServerCheckBreadcrumb } from './breadcrumb-filter'

describe('dropServerCheckBreadcrumb', () => {
	it('drops the server check, whose address may come from a scanned link', () => {
		const crumb = { category: 'fetch', data: { url: 'https://api.a.example/instance-config' } }
		expect(dropServerCheckBreadcrumb(crumb)).toBeNull()
	})

	it('keeps every other breadcrumb', () => {
		const fetchCrumb = { category: 'fetch', data: { url: 'https://api.faufil.app/trpc/x' } }
		const plain = { category: 'app-state', message: 'background' }
		expect(dropServerCheckBreadcrumb(fetchCrumb)).toBe(fetchCrumb)
		expect(dropServerCheckBreadcrumb(plain)).toBe(plain)
	})
})
