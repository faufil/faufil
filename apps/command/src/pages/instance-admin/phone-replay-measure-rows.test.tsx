import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'

import { type ReplayMeasureInput, measureTracks } from '@/lib/phone-replay-measures'
import type { ReplayViewPoint } from '@/lib/phone-replay-view'

import { PhoneReplayTimeline, useReplayCursor } from './phone-replay-timeline'

// The network, signal and app rows of the timeline. Data is invented; times are local.
const at = (h: number, m = 0) => new Date(2026, 11, 26, h, m).getTime()

const points: ReplayViewPoint[] = Array.from({ length: 61 }, (_, m) => ({
	...{ lat: 45, lon: 6, accuracy: 6, speed: null, heading: null, batteryLevel: 90 },
	...{ capturedAt: at(8, m), receivedAt: at(8, m) + 1000, lagSeconds: 1 },
}))

function phone(m: number, fields: Partial<ReplayMeasureInput>): ReplayMeasureInput {
	return {
		...{ source: 'phone', capturedAt: new Date(at(8, m)), batteryLevel: null, isCharging: null },
		...{ network: null, signal: null, powerSaver: null, appState: null, launchId: 'L1' },
		...{ exitReason: null, ...fields },
	}
}

// 08:00 to 08:10 in 4G, nothing measured 08:11 to 08:19, Wi-Fi from 08:20 under a new launch.
const android = [
	...Array.from({ length: 11 }, (_, m) =>
		phone(m, { network: '4g', signal: 3, appState: 'background' }),
	),
	...Array.from({ length: 11 }, (_, i) =>
		phone(20 + i, { network: 'wifi', signal: 4, appState: 'foreground', launchId: 'L2' }),
	),
]

function Harness({ measures }: { measures: ReplayMeasureInput[] }) {
	const cursor = useReplayCursor(points)
	const props = { points, bursts: [], outings: [], tracks: measureTracks(measures) }
	return <PhoneReplayTimeline {...props} cursor={cursor} />
}

const renderWith = (measures: ReplayMeasureInput[]) =>
	render(
		<I18nextProvider i18n={createI18nInstance('fr')}>
			<Harness measures={measures} />
		</I18nextProvider>,
	)

const rowValue = (name: string) =>
	(screen.getByText(name).nextElementSibling as HTMLElement).textContent

function moveTo(minutes: number) {
	fireEvent.change(screen.getByRole('slider', { name: 'Avancement de la lecture' }), {
		target: { value: String(at(8, minutes)) },
	})
}

describe('PhoneReplayTimeline measure rows', () => {
	it('leaves the rows out for a Suivi without any measure', () => {
		renderWith([])
		expect(screen.queryByText('Réseau')).toBeNull()
		expect(screen.queryByText('Signal')).toBeNull()
		expect(screen.queryByText('App')).toBeNull()
		expect(screen.queryByText('App arrêtée')).toBeNull()
	})

	it('writes network, signal and app at the cursor, and nothing where no measure holds', () => {
		renderWith(android)
		expect(rowValue('Réseau')).toBe('4G')
		expect(rowValue('Signal')).toBe('3 sur 4')
		expect(rowValue('App')).toBe('En arrière-plan')

		moveTo(15)
		expect(rowValue('Réseau')).toBe('–')
		expect(rowValue('Signal')).toBe('–')
		expect(rowValue('App')).toBe('Arrêtée')

		moveTo(25)
		expect(rowValue('Réseau')).toBe('Wi-Fi')
		expect(rowValue('App')).toBe('Ouverte')
		expect(screen.getByText('App arrêtée')).toBeTruthy()
	})

	it('measures only part of the Suivi: the rows stay empty past it', () => {
		renderWith(android.slice(0, 5))
		moveTo(40)
		expect(rowValue('Réseau')).toBe('–')
		expect(rowValue('App')).toBe('–')
	})

	it('has no signal row on an iPhone', () => {
		renderWith(android.map((measure) => ({ ...measure, signal: null })))
		expect(screen.queryByText('Signal')).toBeNull()
		expect(rowValue('Réseau')).toBe('4G')
	})

	it('reads no network as « Pas de réseau » and signal 0', () => {
		renderWith([phone(0, { network: 'none', signal: 0 })])
		expect(rowValue('Réseau')).toBe('Pas de réseau')
		expect(rowValue('Signal')).toBe('aucun signal')
	})
})
