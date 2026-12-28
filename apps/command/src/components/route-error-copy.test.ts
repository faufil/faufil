import { describe, expect, it } from 'vitest'

import { resolveRouteErrorCopy } from './route-error-copy'

describe('resolveRouteErrorCopy', () => {
	it('names the Operation and offers the way back on a FORBIDDEN Operation', () => {
		expect(resolveRouteErrorCopy('FORBIDDEN', true)).toEqual({
			titleKey: 'common.forbiddenOperationTitle',
			bodyKey: 'common.forbiddenOperationBody',
			action: 'backToOrganizations',
			showDetail: false,
		})
	})

	it('speaks of a page, not an Operation, on any other FORBIDDEN route', () => {
		const copy = resolveRouteErrorCopy('FORBIDDEN', false)
		expect(copy.titleKey).toBe('common.forbiddenPageTitle')
		expect(copy.bodyKey).toBe('common.forbiddenPageBody')
		expect(copy.action).toBe('backToOrganizations')
		expect(copy.showDetail).toBe(false)
	})

	it.each([undefined, 'NOT_FOUND', 'UNAUTHORIZED'] as const)(
		'keeps the generic copy with Retry and the detail for %s',
		(code) => {
			expect(resolveRouteErrorCopy(code, true)).toEqual({
				titleKey: 'common.routeErrorTitle',
				bodyKey: 'common.routeErrorBody',
				action: 'retry',
				showDetail: true,
			})
		},
	)
})
