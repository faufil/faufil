import { describe, expect, it, vi } from 'vitest'

import { createLoginRedirect, safeReturnTo } from './return-to'

describe('safeReturnTo', () => {
	it('keeps a path of the app, with its query and hash', () => {
		expect(safeReturnTo('/operations/op-1?tab=assets#map')).toBe('/operations/op-1?tab=assets#map')
	})

	it.each([
		undefined,
		'',
		'operations/op-1',
		'http://localhost/operations/op-1',
		'https://evil.example/',
		'//evil.example/',
		'/\\evil.example/',
		'javascript:alert(1)',
		'/\t/evil.example/',
		'/\n/evil.example/',
	])('gives / for %j', (value) => {
		expect(safeReturnTo(value)).toBe('/')
	})
})

describe('createLoginRedirect, a session that expires on an Operation page', () => {
	const operationPage = { pathname: '/operations/op-1', search: '?tab=assets', hash: '#map' }

	it('goes to the login page with the path of the page, never the site address', async () => {
		const navigate = vi.fn().mockResolvedValue(undefined)
		const redirect = createLoginRedirect({
			signOut: vi.fn().mockResolvedValue(undefined),
			navigate,
			location: () => operationPage,
		})

		await redirect()

		expect(navigate).toHaveBeenCalledWith({
			to: '/login',
			search: { returnTo: '/operations/op-1?tab=assets#map' },
		})
	})

	it('reads the page before signing out, and redirects even when sign-out fails', async () => {
		let location = operationPage
		const navigate = vi.fn().mockResolvedValue(undefined)
		const redirect = createLoginRedirect({
			signOut: async () => {
				location = { pathname: '/login', search: '', hash: '' }
				throw new Error('offline')
			},
			navigate,
			location: () => location,
		})

		await redirect()

		expect(navigate).toHaveBeenCalledWith({
			to: '/login',
			search: { returnTo: '/operations/op-1?tab=assets#map' },
		})
	})

	it('gives one redirect for several failed queries, and another for a later expiry', async () => {
		const navigate = vi.fn().mockResolvedValue(undefined)
		const redirect = createLoginRedirect({
			signOut: vi.fn().mockResolvedValue(undefined),
			navigate,
			location: () => operationPage,
		})

		await Promise.all([redirect(), redirect(), redirect()])
		expect(navigate).toHaveBeenCalledTimes(1)

		await redirect()
		expect(navigate).toHaveBeenCalledTimes(2)
	})
})
