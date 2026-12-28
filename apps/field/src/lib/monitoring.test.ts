const mockAddBreadcrumb = jest.fn()
const mockSetTag = jest.fn()

jest.mock('@sentry/react-native', () => ({
	addBreadcrumb: (...args: unknown[]) => mockAddBreadcrumb(...args),
	setTag: (...args: unknown[]) => mockSetTag(...args),
	setUser: jest.fn(),
	init: jest.fn(),
	wrap: jest.fn((App: unknown) => App),
}))

import {
	bucketBackgroundDurationMs,
	recordAppStateTransition,
	recordScreenChange,
} from './monitoring'

// /Sentry FIELD-2 — `recordAppStateTransition` early-returns in dev (same gate as
// every other export here), so exercising the Sentry-calling branch means flipping the
// RN global for the duration of these tests.
const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__

beforeEach(() => {
	;(globalThis as { __DEV__?: boolean }).__DEV__ = false
	mockAddBreadcrumb.mockClear()
	mockSetTag.mockClear()
})

afterAll(() => {
	;(globalThis as { __DEV__?: boolean }).__DEV__ = originalDev
})

describe('bucketBackgroundDurationMs', () => {
	it.each([
		[0, '<1min'],
		[59_999, '<1min'],
		[60_000, '<15min'],
		[15 * 60_000 - 1, '<15min'],
		[15 * 60_000, '<1h'],
		[60 * 60_000 - 1, '<1h'],
		[60 * 60_000, '<4h'],
		[4 * 60 * 60_000 - 1, '<4h'],
		[4 * 60 * 60_000, '4h+'],
		// The real FIELD-2 session length (4h34) — the ticket's own reference point.
		[4 * 60 * 60_000 + 34 * 60_000, '4h+'],
	])('buckets %dms as %s', (ms, bucket) => {
		expect(bucketBackgroundDurationMs(ms)).toBe(bucket)
	})
})

describe('recordAppStateTransition', () => {
	it('always records a breadcrumb for the transition', () => {
		recordAppStateTransition('active', 'background', null)

		expect(mockAddBreadcrumb).toHaveBeenCalledWith(
			expect.objectContaining({ category: 'app.lifecycle', message: 'active -> background' }),
		)
	})

	it('does not set the bucket tag on a transition with no known background duration (e.g. entering background)', () => {
		recordAppStateTransition('active', 'background', null)

		expect(mockSetTag).not.toHaveBeenCalled()
	})

	it('sets the bucket tag on a transition back to foreground, from the real background duration', () => {
		const fourHoursThirtyFourMin = 4 * 60 * 60_000 + 34 * 60_000
		recordAppStateTransition('background', 'active', fourHoursThirtyFourMin)

		expect(mockSetTag).toHaveBeenCalledWith('background_duration_bucket', '4h+')
	})

	it('does nothing in dev builds', () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = true
		recordAppStateTransition('background', 'active', 30_000)

		expect(mockAddBreadcrumb).not.toHaveBeenCalled()
		expect(mockSetTag).not.toHaveBeenCalled()
	})
})

describe('recordScreenChange (Sentry FIELD-4)', () => {
	it('resolves a nested route to its deepest active screen, not the root Stack', () => {
		// Main (root Stack) -> MapTab (tab navigator) -> Map (deepest active screen)
		recordScreenChange({
			index: 0,
			routes: [
				{
					name: 'Main',
					state: {
						index: 0,
						routes: [{ name: 'MapTab', state: { index: 0, routes: [{ name: 'Map' }] } }],
					},
				},
			],
		})

		expect(mockSetTag).toHaveBeenCalledWith('screen', 'Map')
		expect(mockAddBreadcrumb).toHaveBeenCalledWith(
			expect.objectContaining({ category: 'navigation', message: 'Map' }),
		)
	})

	it('resolves a simple root stack with no nested state to its own route', () => {
		recordScreenChange({ index: 0, routes: [{ name: 'Login' }] })

		expect(mockSetTag).toHaveBeenCalledWith('screen', 'Login')
	})

	it('does not throw and does not set a stale tag on an undefined state', () => {
		expect(() => recordScreenChange(undefined)).not.toThrow()
		expect(mockSetTag).not.toHaveBeenCalled()
		expect(mockAddBreadcrumb).not.toHaveBeenCalled()
	})

	it('never leaks route params into the tag or the breadcrumb', () => {
		// The structural `NavigationRouteState` type doesn't declare `params` — a real
		// React Navigation route does, so this cast stands in for one.
		const routeWithParams = {
			name: 'CreatePoiSheet',
			params: { poiId: 'secret-poi-id' },
		} as unknown as { name: string }
		recordScreenChange({ index: 0, routes: [routeWithParams] })

		expect(mockSetTag).toHaveBeenCalledWith('screen', 'CreatePoiSheet')
		const [[breadcrumb]] = mockAddBreadcrumb.mock.calls
		expect(breadcrumb.message).toBe('CreatePoiSheet')
		expect(JSON.stringify(breadcrumb)).not.toContain('secret-poi-id')
	})

	it('does nothing in dev builds', () => {
		;(globalThis as { __DEV__?: boolean }).__DEV__ = true
		recordScreenChange({ index: 0, routes: [{ name: 'Login' }] })

		expect(mockAddBreadcrumb).not.toHaveBeenCalled()
		expect(mockSetTag).not.toHaveBeenCalled()
	})
})
