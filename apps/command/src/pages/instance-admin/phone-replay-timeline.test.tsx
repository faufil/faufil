import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { measureTracks } from '@/lib/phone-replay-measures'
import type { ReplayOuting } from '@/lib/phone-replay-timeline'
import type { ReplayViewPoint } from '@/lib/phone-replay-view'

import { PhoneReplayTimeline, useReplayCursor } from './phone-replay-timeline'

// The playback bar and the rows of the timeline. Data is invented; times are local.
const at = (h: number, m = 0) => new Date(2026, 11, 26, h, m).getTime()

function point(minutes: number, lagSeconds: number, extra: Partial<ReplayViewPoint> = {}) {
	const capturedAt = at(8, minutes)
	return {
		lat: 45,
		lon: 6,
		accuracy: 6,
		speed: null,
		heading: null,
		batteryLevel: 90,
		capturedAt,
		receivedAt: capturedAt + lagSeconds * 1000,
		lagSeconds,
		...extra,
	}
}

// 08:00 to 09:30, one point a minute; 08:40 to 08:51 held back and received at 08:52.
const points: ReplayViewPoint[] = Array.from({ length: 91 }, (_, m) =>
	m >= 40 && m <= 51
		? { ...point(m, (52 - m) * 60), receivedAt: at(8, 52) }
		: point(m, 0.4, m === 90 ? { batteryLevel: 71, accuracy: 31 } : {}),
)

const outing: ReplayOuting = {
	startedAt: new Date(at(8, 10)),
	plannedEndAt: new Date(at(9, 10)),
	endedAt: new Date(at(9, 20)),
	checkInIntervalMinutes: 30,
	graceMinutes: 5,
	checkIns: [at(8, 40), at(9, 17)].map((time) => ({
		capturedAt: new Date(time),
		receivedAt: new Date(time),
	})),
}

function Harness() {
	const cursor = useReplayCursor(points)
	const bursts = [{ receivedAt: at(8, 52), count: 12 }]
	const props = { points, bursts, outings: [outing], tracks: measureTracks([]) }
	return <PhoneReplayTimeline {...props} cursor={cursor} />
}

function renderTimeline() {
	return render(
		<I18nextProvider i18n={createI18nInstance('fr')}>
			<Harness />
		</I18nextProvider>,
	)
}

const rowValue = (name: string) =>
	(screen.getByText(name).nextElementSibling as HTMLElement).textContent

afterEach(() => vi.restoreAllMocks())

describe('PhoneReplayTimeline', () => {
	it('writes each row’s value at the cursor, and moves it with the keyboard', () => {
		renderTimeline()
		expect(rowValue('Envoi des points')).toBe('En direct')
		expect(rowValue('Délai')).toBe('moins de 1 s')
		expect(rowValue('Sortie en solo')).toBe('Aucune')

		const slider = screen.getByRole('slider', { name: 'Curseur' })
		fireEvent.keyDown(slider, { key: 'PageUp' })
		fireEvent.keyDown(slider, { key: 'PageUp' })
		fireEvent.keyDown(slider, { key: 'PageUp' })
		fireEvent.keyDown(slider, { key: 'PageUp' })
		fireEvent.keyDown(slider, { key: 'PageUp' })
		expect(slider.getAttribute('aria-valuetext')).toBe('08:45:00')
		expect(rowValue('Envoi des points')).toBe('Envoyé plus tard')
		expect(rowValue('Délai')).toBe('7 min')
		expect(rowValue('Sortie en solo')).toBe('En cours')

		fireEvent.keyDown(slider, { key: 'End' })
		expect(rowValue('Batterie')).toBe('71 %')
		expect(rowValue('Précision GPS')).toBe('31 m')
	})

	it('counts the points of each burst, and flags a late Check-in', () => {
		renderTimeline()
		expect(screen.getByText('12 points')).toBeTruthy()
		expect(screen.getByText('7 min de retard')).toBeTruthy()
	})

	it('zooms on the cursor, and follows the playback bar', () => {
		renderTimeline()
		const zoom = screen.getByRole('group', { name: 'Zoom' })
		const quarter = within(zoom).getByRole('button', { name: '15 min' })
		fireEvent.change(screen.getByRole('slider', { name: 'Avancement de la lecture' }), {
			target: { value: String(at(9)) },
		})
		fireEvent.click(quarter)
		expect(quarter.getAttribute('aria-pressed')).toBe('true')
		// 08:52:30 to 09:07:30, one tick every 2 min.
		expect(screen.getByText('08:54')).toBeTruthy()
		expect(screen.getByText('09:06')).toBeTruthy()
		expect(screen.queryByText('08:30')).toBeNull()
	})

	it('plays at the chosen speed and stops at the end', () => {
		let frame: FrameRequestCallback | null = null
		vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((callback) => {
			frame = callback
			return 1
		})
		vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {})
		vi.spyOn(performance, 'now').mockReturnValue(0)
		renderTimeline()
		const slider = screen.getByRole('slider', { name: 'Curseur' })
		fireEvent.click(screen.getByRole('button', { name: '×240' }))
		fireEvent.click(screen.getByRole('button', { name: 'Lire' }))
		act(() => frame?.(5000)) // 5 s at ×240: 20 min
		expect(slider.getAttribute('aria-valuetext')).toBe('08:20:00')
		act(() => frame?.(60_000))
		expect(slider.getAttribute('aria-valuetext')).toBe('09:30:00')
		expect(screen.getByRole('button', { name: 'Lire' })).toBeTruthy()
	})
})
