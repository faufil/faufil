const mockAddBreadcrumb = jest.fn()
const mockSetTag = jest.fn()
const mockInit = jest.fn()

jest.mock('@sentry/react-native', () => ({
	addBreadcrumb: (...args: unknown[]) => mockAddBreadcrumb(...args),
	setTag: (...args: unknown[]) => mockSetTag(...args),
	setUser: jest.fn(),
	init: (...args: unknown[]) => mockInit(...args),
	wrap: jest.fn((App: unknown) => App),
}))

import { initMonitoring, recordAppStateTransition, recordScreenChange } from './monitoring'

// The DSN comes from the build configuration; a build without one (a fork,
// a contributor's checkout) must never initialise Sentry or record anything.
const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__
const originalDsn = process.env.NAVIS_SENTRY_DSN

beforeEach(() => {
	;(globalThis as { __DEV__?: boolean }).__DEV__ = false
	process.env.NAVIS_SENTRY_DSN = 'https://key@example.invalid/1'
	mockInit.mockClear()
	mockAddBreadcrumb.mockClear()
	mockSetTag.mockClear()
})

afterAll(() => {
	if (originalDsn === undefined) Reflect.deleteProperty(process.env, 'NAVIS_SENTRY_DSN')
	else process.env.NAVIS_SENTRY_DSN = originalDsn
	;(globalThis as { __DEV__?: boolean }).__DEV__ = originalDev
})

describe('without a DSN in the build configuration', () => {
	beforeEach(() => {
		Reflect.deleteProperty(process.env, 'NAVIS_SENTRY_DSN')
	})

	it('does not initialise Sentry', () => {
		initMonitoring()
		expect(mockInit).not.toHaveBeenCalled()
	})

	it('records nothing', () => {
		recordAppStateTransition('active', 'background', null)
		recordScreenChange({ routes: [{ name: 'Map' }] })
		expect(mockAddBreadcrumb).not.toHaveBeenCalled()
		expect(mockSetTag).not.toHaveBeenCalled()
	})
})

describe('with a DSN in the build configuration', () => {
	it('initialises Sentry with that DSN', () => {
		initMonitoring()
		expect(mockInit).toHaveBeenCalledWith(
			expect.objectContaining({ dsn: 'https://key@example.invalid/1' }),
		)
	})
})
