import TestRenderer, { act } from 'react-test-renderer'

import type { OutboxEntry } from '../lib/poi-outbox'
import type { FieldOutboxApi } from './useFieldOutbox'
import { useTourGestures } from './useTourGestures'

const mockMutate = jest.fn()
let mockInvalidate = jest.fn().mockResolvedValue(undefined)
const mockMarkOwn = jest.fn()
const mockCalls: string[] = []
const mockOnSuccess: Record<string, () => Promise<void> | void> = {}

jest.mock('@tanstack/react-query', () => ({
	useQueryClient: () => ({
		invalidateQueries: (arg: { queryKey: string[] }) => {
			mockCalls.push(`invalidate:${arg.queryKey[0]}`)
			return mockInvalidate(arg)
		},
	}),
	useMutation: (options: { name: string; onSuccess?: () => Promise<void> | void }) => {
		if (options.onSuccess) mockOnSuccess[options.name] = options.onSuccess
		return { mutate: (...args: unknown[]) => mockMutate(options.name, ...args), isPending: false }
	},
}))
jest.mock('../lib/tour-own-gesture', () => ({ markOwnTourGesture: () => mockMarkOwn() }))
jest.mock('../lib/trpc', () => {
	const key = (name: string) => ({ queryKey: () => [name] })
	const mutation = (name: string) => ({
		mutationOptions: (options: object) => ({ name, ...options }),
	})
	return {
		useTRPC: () => ({
			tour: {
				list: key('tours'),
				advance: mutation('advance'),
				addStop: mutation('addStop'),
				removeStop: mutation('removeStop'),
				reorder: mutation('reorder'),
			},
			poiAssignment: {
				unassign: mutation('unassign'),
				myCurrent: key('myCurrent'),
				listActive: key('listActive'),
				listRoutes: key('listRoutes'),
			},
		}),
	}
})

type Gestures = ReturnType<typeof useTourGestures>
type Outcome = Awaited<ReturnType<FieldOutboxApi['submit']>>
let gestures: Gestures | undefined
const mockSubmit = jest.fn(async (_entry: OutboxEntry): Promise<Outcome> => ({ kind: 'sent' }))
interface ProbeProps {
	offline: boolean
	onAdvanced?: () => void
	headId?: string | null
}
function Probe({ offline, onAdvanced, headId = null }: ProbeProps) {
	gestures = useTourGestures({
		...{ operationId: 'op', offline, onAdvanced, headId },
		outbox: { submit: mockSubmit },
		advanceTo: { poiId: 'poi-2', fromDispatchId: 'dispatch-1' },
	})
	return null
}
let renderer: TestRenderer.ReactTestRenderer | undefined
function mount(offline: boolean, onAdvanced?: () => void) {
	act(() => {
		renderer = TestRenderer.create(<Probe offline={offline} onAdvanced={onAdvanced} />)
	})
}
const current = () => gestures as Gestures

beforeEach(() => {
	jest.clearAllMocks()
	mockInvalidate = jest.fn().mockResolvedValue(undefined)
	mockCalls.length = 0
})

describe('useTourGestures', () => {
	it.each([
		['addStop', (g: Gestures) => g.addStop('asset-1', 'poi-1')],
		['removeStop', (g: Gestures) => g.removeStop('stop-1')],
		['reorder', (g: Gestures) => g.reorder('asset-1', ['s2', 's1'])],
		['removeHead', (g: Gestures) => g.removeHead('dispatch-1')],
	])('refuses %s without a network call when the Liaison is lost', (_name, gesture) => {
		mount(true)
		act(() => gesture(current()))
		expect(mockMutate).not.toHaveBeenCalled()
		expect(current().feedbackKey).toBe('field.tour.offlineRefused')
	})

	it('sends the gesture with its arguments when the Liaison holds', () => {
		mount(false)
		act(() => current().reorder('asset-1', ['s2', 's1']))
		expect(mockMutate).toHaveBeenCalledWith(
			'reorder',
			{ assetId: 'asset-1', stopIds: ['s2', 's1'] },
			expect.any(Object),
		)
		expect(current().feedbackKey).toBeNull()
	})

	it('marks a stop edit as the crew own gesture', async () => {
		mount(false)
		await act(async () => {
			await mockOnSuccess.addStop?.()
		})
		expect(mockMarkOwn).toHaveBeenCalledTimes(1)
	})

	// « Naviguer » goes into the outbox, with or without the Liaison.
	it.each([false, true])(
		'queues « Naviguer » with its gesture (Liaison lost: %s)',
		async (offline) => {
			mount(offline)
			await act(async () => current().advance('asset-1'))
			expect(mockMutate).not.toHaveBeenCalled()
			expect(mockSubmit).toHaveBeenCalledTimes(1)
			expect(mockSubmit.mock.calls[0]?.[0]).toMatchObject({
				kind: 'tour-advance',
				operationId: 'op',
				assetId: 'asset-1',
				poiId: 'poi-2',
				fromDispatchId: 'dispatch-1',
				status: 'pending',
			})
			expect(current().feedbackKey).toBeNull()
		},
	)

	it('takes a second « Naviguer » before the first shows as one gesture', async () => {
		mount(false)
		await act(async () => {
			current().advance('asset-1')
			current().advance('asset-1')
		})
		expect(mockSubmit).toHaveBeenCalledTimes(1)
		expect(current().busy).toBe(true)
	})

	it('calls onAdvanced once the new Dépêche shows, not before', async () => {
		const onAdvanced = jest.fn()
		mount(false, onAdvanced)
		await act(async () => current().advance('asset-1'))
		expect(onAdvanced).not.toHaveBeenCalled()
		act(() => renderer?.update(<Probe offline={false} onAdvanced={onAdvanced} headId="new" />))
		expect(onAdvanced).toHaveBeenCalledTimes(1)
		expect(current().busy).toBe(false)
	})

	it('says so when the outbox is full, and lets the crew try again', async () => {
		mockSubmit.mockResolvedValueOnce({ kind: 'queued', accepted: false })
		mount(false)
		await act(async () => current().advance('asset-1'))
		expect(current().feedbackKey).toBe('field.tour.failed')
		expect(current().busy).toBe(false)
	})

	it('ends the Dépêche in progress once, even tapped twice', () => {
		mount(false)
		act(() => {
			current().removeHead('dispatch-1')
			current().removeHead('dispatch-1')
		})
		expect(mockMutate).toHaveBeenCalledTimes(1)
		expect(mockMutate).toHaveBeenCalledWith('unassign', { id: 'dispatch-1' }, expect.any(Object))
	})

	it('says so when the server refuses to end the Dépêche, and lets the crew retry', () => {
		mount(false)
		act(() => current().removeHead('dispatch-1'))
		const [, , options] = mockMutate.mock.calls[0] as [
			string,
			unknown,
			{ onError: (e: unknown) => void; onSettled: () => void },
		]
		act(() => {
			options.onError({ data: { code: 'FORBIDDEN', httpStatus: 403 } })
			options.onSettled()
		})
		expect(current().feedbackKey).toBe('field.tour.failed')
		act(() => current().removeHead('dispatch-1'))
		expect(mockMutate).toHaveBeenCalledTimes(2)
	})

	it('reloads the Tournée and the Dépêche once the Dépêche is ended', async () => {
		mount(false)
		await act(async () => {
			await mockOnSuccess.unassign?.()
		})
		expect(mockCalls).toEqual(
			expect.arrayContaining(['invalidate:tours', 'invalidate:myCurrent', 'invalidate:listActive']),
		)
	})
})
