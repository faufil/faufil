import { describe, expect, it } from 'vitest'

import { router } from '@/router'

import { UNKNOWN_PAGE, pageTemplate } from './analytics-events'

// Chaque route de router.tsx, ouverte avec de vrais identifiants, des
// paramètres et un fragment : aucun ne doit se retrouver dans la page envoyée.
const SECRET = 'S3CR3T'

function concretePath(fullPath: string, index: number): string {
	return fullPath.replace(/\$[A-Za-z_]+/g, (name) => `${SECRET}-${index}-${name.slice(1)}`)
}

const routes = Object.values(router.routesById).filter(
	(route) => route.fullPath && !route.isRoot && route.children === undefined,
)

function templateFor(href: string) {
	const parsed = new URL(href, 'https://faufil.app')
	const matches = router.matchRoutes(parsed.pathname, Object.fromEntries(parsed.searchParams), {
		throwOnError: false,
	})
	return pageTemplate(matches)
}

describe('page template sent for each route', () => {
	it('covers a reasonable route table', () => {
		expect(routes.length).toBeGreaterThan(30)
	})

	it.each(routes.map((route, index) => [route.fullPath, index] as const))(
		'%s carries no identifier, parameter or fragment',
		(fullPath, index) => {
			const path = concretePath(fullPath, index)
			const href = `${path}?token=${SECRET}&lat=1#${SECRET}`
			const sent = templateFor(href)
			expect(sent).not.toContain(SECRET)
			expect(sent).not.toContain('?')
			expect(sent).not.toContain('#')
			expect(sent).toBe(fullPath.length > 1 ? fullPath.replace(/\/+$/, '') : fullPath)
		},
	)

	it('sends /p/$operationId without the secret fragment', () => {
		expect(templateFor(`/p/${SECRET}#${SECRET}`)).toBe('/p/$operationId')
	})

	it('sends /sms without the records after #', () => {
		expect(templateFor(`/sms#${SECRET}`)).toBe('/sms')
	})

	it('sends /reset-password without its token', () => {
		expect(templateFor(`/reset-password?token=${SECRET}`)).toBe('/reset-password')
	})

	it('sends an unknown address as /inconnue', () => {
		expect(templateFor(`/nope/${SECRET}`)).toBe(UNKNOWN_PAGE)
		expect(templateFor(`/operations/${SECRET}/nope`)).toBe(UNKNOWN_PAGE)
	})
})
