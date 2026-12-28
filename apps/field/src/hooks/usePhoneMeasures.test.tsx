import TestRenderer, { act } from 'react-test-renderer'

// When MainTabs starts, stops and sends the Mesures du téléphone.
const mockRun = jest.fn(async (..._args: unknown[]) => undefined)
const mockSend = jest.fn(async (..._args: unknown[]) => undefined)
const mockStop = jest.fn(async () => undefined)
const mockSolo = jest.fn(async (_active: boolean) => undefined)
jest.mock('../lib/phone-measures', () => ({
	phoneMeasuresClient: () => ({ fetchConfig: jest.fn(), send: jest.fn() }),
	runPhoneMeasures: (...args: unknown[]) => mockRun(...args),
	sendPhoneMeasures: (...args: unknown[]) => mockSend(...args),
	stopPhoneMeasures: () => mockStop(),
	setPhoneMeasuresSoloOuting: (active: boolean) => mockSolo(active),
}))
const mockTrpcClient = {}
jest.mock('../lib/trpc', () => ({ useTRPCClient: () => mockTrpcClient }))
let mockActive = true
jest.mock('./useAppStateActive', () => ({ useAppStateActive: () => mockActive }))

import { type PhoneMeasuresInput, usePhoneMeasures } from './usePhoneMeasures'

const OPERATION = 'op-1'
const base: PhoneMeasuresInput = {
	operationId: OPERATION,
	paused: false,
	soloOutingActive: false,
	lastReadingAt: null,
}

function Probe(props: PhoneMeasuresInput) {
	usePhoneMeasures(props)
	return null
}

let renderer: TestRenderer.ReactTestRenderer
function render(props: PhoneMeasuresInput) {
	act(() => {
		renderer = TestRenderer.create(<Probe {...props} />)
	})
}
function update(props: PhoneMeasuresInput) {
	act(() => renderer.update(<Probe {...props} />))
}

beforeEach(() => {
	jest.clearAllMocks()
	mockActive = true
})
afterEach(() => act(() => renderer.unmount()))

describe('usePhoneMeasures', () => {
	it('starts with the tracking of an Operation', () => {
		render({ ...base, soloOutingActive: true })
		expect(mockRun).toHaveBeenCalledWith(expect.anything(), OPERATION, true)
	})

	it('waits for tracking to run', () => {
		render({ ...base, operationId: null })
		expect(mockRun).not.toHaveBeenCalled()
	})

	it('stops during a Pause « Indisponible », and starts again after it', () => {
		render(base)
		update({ ...base, paused: true })
		expect(mockStop).toHaveBeenCalledTimes(1)
		mockRun.mockClear()
		update(base)
		expect(mockRun).toHaveBeenCalledTimes(1)
	})

	it('does not stop when MainTabs unmounts: only a real ending does', () => {
		render(base)
		act(() => renderer.unmount())
		expect(mockStop).not.toHaveBeenCalled()
		render(base)
	})

	it('asks again at each return to the foreground', () => {
		mockActive = false
		render(base)
		expect(mockRun).not.toHaveBeenCalled()
		mockActive = true
		update({ ...base })
		expect(mockRun).toHaveBeenCalledTimes(1)
	})

	it('sends at each position received, not during a Pause', () => {
		render(base)
		update({ ...base, lastReadingAt: new Date(1_000) })
		update({ ...base, lastReadingAt: new Date(2_000) })
		expect(mockSend).toHaveBeenCalledTimes(2)
		update({ ...base, paused: true, lastReadingAt: new Date(3_000) })
		expect(mockSend).toHaveBeenCalledTimes(2)
	})

	it('tells the native side when a Sortie en solo starts and ends', () => {
		render(base)
		update({ ...base, soloOutingActive: true })
		update({ ...base, soloOutingActive: false })
		expect(mockSolo.mock.calls.map(([active]) => active)).toEqual([false, true, false])
	})
})
