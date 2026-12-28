import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { PhoneReplayBar, type PhoneReplayBarProps } from './phone-replay-bar'

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const MINUTE = 60_000
const START = new Date(2026, 11, 26, 9, 11, 0).getTime()
const NOW = START + 300 * MINUTE // 14:11, a 5 h Operation
// 300 px for 300 minutes: one pixel a minute on the track.
const TRACK = { left: 20, top: 700, width: 300, height: 44 }

function renderBar(props: Partial<PhoneReplayBarProps> = {}) {
	const handlers = {
		onPlayPause: vi.fn(),
		onSpeedChange: vi.fn(),
		onScrubStart: vi.fn(),
		onScrub: vi.fn(),
		onScrubCommit: vi.fn(),
		onGoLive: vi.fn(),
	}
	render(
		<I18nextProvider i18n={i18n}>
			<PhoneReplayBar
				operationStart={START}
				now={NOW}
				selectedTime={NOW}
				isLive
				isPlaying={false}
				speed={16}
				{...handlers}
				{...props}
			/>
		</I18nextProvider>,
	)
	const slider = screen.getByRole('slider', { name: 'Position dans le temps' })
	slider.getBoundingClientRect = () =>
		({ ...TRACK, right: TRACK.left + TRACK.width, bottom: TRACK.top + TRACK.height }) as DOMRect
	return { ...handlers, slider }
}

const CENTER_Y = TRACK.top + TRACK.height / 2
const hm = (time: number) =>
	new Date(time).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' })

describe('PhoneReplayBar', () => {
	it('shows the time, the date, the start and the speeds, without the activity strip', () => {
		renderBar({ isLive: false, selectedTime: START + 162 * MINUTE })

		expect(screen.getByText('11:53')).toBeTruthy()
		expect(screen.getByText('26 décembre')).toBeTruthy()
		expect(screen.getByText('Début 09:11')).toBeTruthy()
		expect(screen.getByRole('button', { name: '×16' }).getAttribute('aria-pressed')).toBe('true')
		expect(screen.queryByTestId('replay-moving-now')).toBeNull()
	})

	it('jumps to the time under the finger, shows it above the finger, commits on release', () => {
		const { slider, onScrubStart, onScrub, onScrubCommit } = renderBar()

		fireEvent.pointerDown(slider, { clientX: 170, clientY: CENTER_Y, pointerId: 1 })
		expect(onScrubStart).toHaveBeenCalledOnce()
		expect(onScrub).toHaveBeenLastCalledWith(START + 150 * MINUTE)
		expect(screen.getByTestId('phone-replay-finger-time').textContent).toBe(
			hm(START + 150 * MINUTE),
		)

		fireEvent.pointerUp(slider, { pointerId: 1 })
		expect(onScrubCommit).toHaveBeenCalledWith(START + 150 * MINUTE)
		expect(screen.queryByTestId('phone-replay-finger-time')).toBeNull()
	})

	it('reaches one precise minute with the finger raised above the track', () => {
		const { slider, onScrub, onScrubCommit } = renderBar()

		fireEvent.pointerDown(slider, { clientX: 170, clientY: CENTER_Y, pointerId: 1 })
		// Raised 200 px: 16 px of finger for one minute.
		fireEvent.pointerMove(slider, { clientX: 170, clientY: CENTER_Y - 200, pointerId: 1 })
		fireEvent.pointerMove(slider, { clientX: 186, clientY: CENTER_Y - 200, pointerId: 1 })
		expect(onScrub).toHaveBeenLastCalledWith(START + 151 * MINUTE)
		// Three minutes more, a few pixels at a time.
		for (let x = 190; x <= 234; x += 4) {
			fireEvent.pointerMove(slider, { clientX: x, clientY: CENTER_Y - 200, pointerId: 1 })
		}
		fireEvent.pointerUp(slider, { pointerId: 1 })
		expect(onScrubCommit).toHaveBeenCalledWith(START + 154 * MINUTE)
	})

	it('always lands on a whole minute', () => {
		const { slider, onScrub } = renderBar()

		fireEvent.pointerDown(slider, { clientX: 170.4, clientY: CENTER_Y, pointerId: 1 })
		const time = onScrub.mock.lastCall?.[0] as number
		expect((time - START) % MINUTE).toBe(0)
	})

	it('moves a minute per arrow key', () => {
		const selectedTime = START + 60 * MINUTE
		const { slider, onScrub, onScrubCommit } = renderBar({ isLive: false, selectedTime })

		fireEvent.keyDown(slider, { key: 'ArrowRight' })
		expect(onScrub).toHaveBeenLastCalledWith(selectedTime + MINUTE)
		fireEvent.keyUp(slider, { key: 'ArrowRight' })
		expect(onScrubCommit).toHaveBeenCalledWith(selectedTime + MINUTE)
	})

	it('goes back to the live edge, which is already there when live', () => {
		const past = renderBar({ isLive: false, selectedTime: START })
		fireEvent.click(screen.getByRole('button', { name: 'Revenir au direct' }))
		expect(past.onGoLive).toHaveBeenCalledOnce()
	})

	it('keeps « Revenir au direct » disabled at the live edge', () => {
		renderBar()
		expect(screen.getByRole('button', { name: 'Revenir au direct' }).hasAttribute('disabled')).toBe(
			true,
		)
	})
})
