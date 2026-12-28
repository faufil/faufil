import TestRenderer, { act } from 'react-test-renderer'

import type { MotionReport, MotionState } from '../lib/motion'

const mockStart = jest.fn(async () => 'wakeup')
const mockStop = jest.fn(async () => undefined)
let mockOnState: ((state: MotionState) => void) | null = null
let mockOnReport: ((report: MotionReport) => void) | null = null
jest.mock('../lib/motion', () => ({
	motion: {
		start: () => mockStart(),
		stop: () => mockStop(),
		onStateChange: (listener: (state: MotionState) => void) => {
			mockOnState = listener
			return () => {
				mockOnState = null
			}
		},
		onReport: (listener: (report: MotionReport) => void) => {
			mockOnReport = listener
			return () => {
				mockOnReport = null
			}
		},
	},
}))

const mockLog = jest.fn()
jest.mock('../lib/diagnostic-log', () => ({
	logDiagnosticEvent: (...args: unknown[]) => mockLog(...args),
}))

import { describeReport, useSoloMotionMeasure } from './useSoloMotionMeasure'

function Probe({ running }: { running: boolean }) {
	useSoloMotionMeasure(running)
	return null
}

let renderer: TestRenderer.ReactTestRenderer | null = null

async function render(running: boolean) {
	await act(async () => {
		if (renderer) renderer.update(<Probe running={running} />)
		else renderer = TestRenderer.create(<Probe running={running} />)
	})
}

const logged = () => mockLog.mock.calls.map((call) => call[1])

afterEach(async () => {
	await act(async () => {
		renderer?.unmount()
	})
	renderer = null
	jest.clearAllMocks()
})

describe('useSoloMotionMeasure', () => {
	it('never reads the sensor outside a Sortie en solo', async () => {
		await render(false)
		expect(mockStart).not.toHaveBeenCalled()
		expect(mockOnState).toBeNull()
	})

	it('starts with the Sortie and stops at its end, a Pause or an unmount', async () => {
		await render(true)
		expect(mockStart).toHaveBeenCalledTimes(1)
		expect(logged()).toContain('Mouvement : mesure démarrée (wakeup)')

		await render(false)
		expect(mockStop).toHaveBeenCalledTimes(1)
		expect(mockOnState).toBeNull()

		await render(true)
		await act(async () => {
			renderer?.unmount()
		})
		renderer = null
		expect(mockStart).toHaveBeenCalledTimes(2)
		expect(mockStop).toHaveBeenCalledTimes(2)
	})

	it('writes every state change and every report to the diagnostic log', async () => {
		await render(true)
		act(() => {
			mockOnState?.({ state: 'still', secondsSinceMovement: 60.4 })
			mockOnState?.({ state: 'unavailable' })
			mockOnReport?.({ state: 'still', maxVariation: 0.0412, samples: 598, mode: 'wakeup' })
		})
		expect(logged()).toEqual(
			expect.arrayContaining([
				'Mouvement : immobile depuis 60 s',
				'Mouvement : pas de mesure',
				'Mouvement : still, variation max 0.041 m/s², 598 mesures (wakeup)',
			]),
		)
	})
})

describe('describeReport', () => {
	it('gives the time since the last movement when there is one', () => {
		expect(
			describeReport({
				state: 'moving',
				maxVariation: 1.5,
				samples: 600,
				mode: 'coremotion',
				secondsSinceMovement: 12.2,
			}),
		).toBe(
			'Mouvement : moving, variation max 1.500 m/s², 600 mesures, 12 s sans mouvement (coremotion)',
		)
	})
})
