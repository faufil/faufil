import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'

// The page's one cursor: an episode moves it and its zoom, and neither the zoom nor
// the cursor asks the server again (each read writes a Registre line).
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 26, 8, minutes)).toISOString()
const replayOptions = vi.fn()

function point(minutes: number, lagSeconds: number) {
	const time = at(minutes)
	return {
		...{ lat: 45, lon: 6, accuracy: 8, speed: null, heading: null, batteryLevel: 90 },
		...{ capturedAt: time, receivedAt: time, lagSeconds },
	}
}

const data = {
	points: [point(0, 2), point(10, 2), point(80, 900)],
	sampleEvery: 1,
	summary: {
		...{ startedAt: at(0), endedAt: at(80), pointCount: 3, liveShare: 0.6 },
		...{ longestLagSeconds: 900, silentSeconds: 600, batteryLossPerHour: null, bands: [] },
	},
	episodes: [{ kind: 'gap', from: at(10), to: at(20), seconds: 600, cause: 'unknown' }],
	...{ pauses: [], measures: [] },
	soloOutings: [],
}

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ refetch: vi.fn(), data }) }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		phoneReplay: { getReplay: { queryOptions: (input: unknown) => replayOptions(input) ?? {} } },
	}),
}))
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('./phone-replay-map', () => ({ PhoneReplayMap: () => <div /> }))

const { PhoneReplay } = await import('./phone-replay')

describe('PhoneReplay cursor', () => {
	it('opens the zoom that holds an episode, and reads the Suivi only once', () => {
		const interval = { from: new Date(at(0)), to: new Date(at(81)) }
		render(
			<I18nextProvider i18n={createI18nInstance('fr')}>
				<PhoneReplay
					person={{ operationId: 'op', assetId: 'asset', userId: null }}
					phoneTitle="Téléphone"
					device={null}
					interval={interval}
				/>
			</I18nextProvider>,
		)
		fireEvent.click(screen.getByRole('button', { name: /Aucun point pendant 10 min/ }))
		expect(screen.getByRole('button', { name: '15 min' }).getAttribute('aria-pressed')).toBe('true')
		const slider = screen.getByRole('slider', { name: 'Curseur' })
		expect(slider.getAttribute('aria-valuetext')).toBe(
			new Intl.DateTimeFormat('fr', { timeStyle: 'medium' }).format(new Date(at(10))),
		)

		fireEvent.click(screen.getByRole('button', { name: '1 h' }))
		fireEvent.click(screen.getByRole('button', { name: 'Tout' }))
		fireEvent.keyDown(slider, { key: 'End' })
		// Zoom and cursor live below the query: it is built once, with the Suivi's interval.
		expect(replayOptions).toHaveBeenCalledTimes(1)
		expect(replayOptions.mock.calls[0]?.[0]).toMatchObject(interval)
	})
})
