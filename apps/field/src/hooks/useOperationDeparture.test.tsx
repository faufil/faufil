import TestRenderer, { act } from 'react-test-renderer'

// Mirrors useSessionRevocationWipe.test.tsx's own Probe-component pattern.
const mockStopPositionTracking = jest.fn().mockResolvedValue(undefined)
jest.mock('../lib/stop-tracking', () => ({
	stopPositionTracking: (...args: unknown[]) => mockStopPositionTracking(...args),
}))

let mockNotificationTarget: 'Messages' | 'Me' | 'Map' | null = null
const mockClearNotificationTarget = jest.fn()
jest.mock('./useNotificationNavigation', () => ({
	useNotificationNavigation: () => ({
		target: mockNotificationTarget,
		clear: mockClearNotificationTarget,
	}),
}))

import type { StatusRow } from '../lib/leave-operation'
import { useOperationDeparture } from './useOperationDeparture'

const mockOutboxSubmit = jest.fn().mockResolvedValue({ kind: 'sent' })
const outbox = {
	entries: [],
	enqueue: jest.fn(),
	cancel: jest.fn(),
	dismiss: jest.fn(),
	drain: jest.fn(),
	submit: mockOutboxSubmit,
} as unknown as import('./useFieldOutbox').FieldOutboxApi

// Android back is covered with a real navigator in useOperationDeparture.back.test.tsx.
function fakeNavigation() {
	return { replace: jest.fn() }
}

let hookResult: ReturnType<typeof useOperationDeparture>

function Probe(props: {
	navigation: ReturnType<typeof fakeNavigation>
	statuses: readonly StatusRow[]
	hasActiveAssignment: boolean
}) {
	hookResult = useOperationDeparture({
		operationId: 'op-1',
		// The real navigation prop carries more than this test doubles, but
		// `useOperationDeparture` only ever calls `.replace`.
		navigation: props.navigation as unknown as Parameters<
			typeof useOperationDeparture
		>[0]['navigation'],
		hasActiveAssignment: props.hasActiveAssignment,
		statuses: props.statuses,
		cutEmissionNow: mockCutEmissionNow,
		outbox,
		ensureStatusList: () => Promise.resolve(props.statuses),
	})
	return null
}

const mockCutEmissionNow = jest.fn()
const UNAVAILABLE_STATUS: StatusRow = { id: 'status-unavailable', code: 'unavailable' }
const AVAILABLE_STATUS: StatusRow = { id: 'status-available', code: 'available' }

async function renderProbe(
	overrides: Partial<{
		statuses: readonly StatusRow[]
		hasActiveAssignment: boolean
	}> = {},
) {
	const navigation = fakeNavigation()
	const statuses = overrides.statuses ?? [UNAVAILABLE_STATUS]
	const hasActiveAssignment = overrides.hasActiveAssignment ?? true
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<Probe
				navigation={navigation}
				statuses={statuses}
				hasActiveAssignment={hasActiveAssignment}
			/>,
		)
	})
	return {
		navigation,
		rerender: async () => {
			await act(async () => {
				renderer.update(
					<Probe
						navigation={navigation}
						statuses={statuses}
						hasActiveAssignment={hasActiveAssignment}
					/>,
				)
			})
		},
	}
}

beforeEach(() => {
	jest.clearAllMocks()
	mockNotificationTarget = null
})

describe('useOperationDeparture (extracted from MainTabs.tsx)', () => {
	describe('exit doors', () => {
		it('handleLeaveOperation stops tracking, navigates, then releases the Moyen fire-and-forget', async () => {
			const { navigation } = await renderProbe({ hasActiveAssignment: true })

			await act(async () => {
				await hookResult.handleLeaveOperation()
				await Promise.resolve()
				await Promise.resolve()
			})

			expect(mockStopPositionTracking).toHaveBeenCalledWith('leave-operation')
			expect(navigation.replace).toHaveBeenCalledWith('OperationPicker')
			expect(mockOutboxSubmit).toHaveBeenCalledWith(
				expect.objectContaining({ kind: 'asset-set-status', statusId: 'status-unavailable' }),
			)
		})

		it('handlePauseNow cuts emission and submits the unavailable status', async () => {
			await renderProbe()
			act(() => {
				hookResult.handlePauseNow()
			})
			expect(mockCutEmissionNow).toHaveBeenCalledTimes(1)
			expect(mockOutboxSubmit).toHaveBeenCalledWith(
				expect.objectContaining({ kind: 'asset-set-status', statusId: 'status-unavailable' }),
			)
		})

		it('handleResume submits the available status', async () => {
			await renderProbe({ statuses: [UNAVAILABLE_STATUS, AVAILABLE_STATUS] })
			act(() => {
				hookResult.handleResume()
			})
			expect(mockOutboxSubmit).toHaveBeenCalledWith(
				expect.objectContaining({ kind: 'asset-set-status', statusId: 'status-available' }),
			)
		})

		it('handleResume is a no-op when the Operation has no `available` status', async () => {
			await renderProbe({ statuses: [UNAVAILABLE_STATUS] })
			act(() => {
				hookResult.handleResume()
			})
			expect(mockOutboxSubmit).not.toHaveBeenCalled()
		})
	})

	describe('notification navigation', () => {
		it('navigates the captured tab ref to a pending notification target and clears it', async () => {
			const { rerender } = await renderProbe()
			const tabNav = { navigate: jest.fn() }
			hookResult.tabNavigationRef.current = tabNav as never

			mockNotificationTarget = 'Messages'
			await rerender()

			expect(tabNav.navigate).toHaveBeenCalledWith('Messages')
			expect(mockClearNotificationTarget).toHaveBeenCalled()
		})
	})
})
