import TestRenderer, { act } from 'react-test-renderer'

const mockSetSoloOutingAwake = jest.fn(async (_awake: boolean) => undefined)
jest.mock('../lib/location', () => ({
	locationProvider: {
		setSoloOutingAwake: (awake: boolean) => mockSetSoloOutingAwake(awake),
	},
}))

import { useSoloOutingAwake } from './useSoloOutingAwake'

type Props = Parameters<typeof useSoloOutingAwake>[0]

function Probe(props: Props) {
	useSoloOutingAwake(props)
	return null
}

let renderer: TestRenderer.ReactTestRenderer | null = null

async function render(props: Props) {
	await act(async () => {
		if (renderer) renderer.update(<Probe {...props} />)
		else renderer = TestRenderer.create(<Probe {...props} />)
	})
}

const lastAwake = () => mockSetSoloOutingAwake.mock.calls.at(-1)?.[0]

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
	mockSetSoloOutingAwake.mockClear()
})

describe('useSoloOutingAwake', () => {
	it('wakes the SDK while a Sortie runs, even before the server answered', async () => {
		await render({ outingId: 'outing-1', endPending: false, loaded: false })
		expect(lastAwake()).toBe(true)
	})

	it('hands the SDK back when the Sortie is ended from the PC', async () => {
		await render({ outingId: 'outing-1', endPending: false, loaded: true })
		await render({ outingId: null, endPending: false, loaded: true })
		expect(lastAwake()).toBe(false)
	})

	it('hands the SDK back as soon as an end is queued on the phone, network or not', async () => {
		await render({ outingId: 'outing-1', endPending: false, loaded: false })
		await render({ outingId: 'outing-1', endPending: true, loaded: false })
		expect(lastAwake()).toBe(false)
	})

	it('does not undo the cold-start settings before anything is known', async () => {
		await render({ outingId: null, endPending: false, loaded: false })
		expect(mockSetSoloOutingAwake).not.toHaveBeenCalled()
	})

	it('says the usual settings once the server answered there is no Sortie', async () => {
		await render({ outingId: null, endPending: false, loaded: true })
		expect(lastAwake()).toBe(false)
	})

	it('asks again only on a change', async () => {
		await render({ outingId: 'outing-1', endPending: false, loaded: true })
		await render({ outingId: 'outing-1', endPending: false, loaded: true })
		expect(mockSetSoloOutingAwake).toHaveBeenCalledTimes(1)
	})
})
