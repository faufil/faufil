import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// The states of the Suivis list and of a replay. Data is invented.
type Result = { data?: unknown; isLoading?: boolean; isError?: boolean }
let replay: Result = {}
let pages: Result[] = []
const drilldownMounted = vi.fn()

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ refetch: vi.fn(), ...replay }),
	useQueries: () => pages.map((page) => ({ refetch: vi.fn(), ...page })),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		phoneReplay: {
			getReplay: { queryOptions: () => ({}) },
			listTrackingSessions: { queryOptions: () => ({}) },
		},
	}),
}))
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))
vi.mock('./phone-replay-map', () => ({ PhoneReplayMap: () => <div data-testid="map" /> }))
vi.mock('./tracker-frames-drilldown', () => ({
	TrackerFramesDrilldown: () => {
		drilldownMounted()
		return <div data-testid="raw" />
	},
}))

const { I18nextProvider } = await import('react-i18next')
const { PhoneReplay } = await import('./phone-replay')
const { TrackingSessionList } = await import('./tracking-session-list')

const person = { operationId: 'op', assetId: 'asset', userId: null }
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 26, 8, minutes)).toISOString()
const interval = { from: new Date(at(0)), to: new Date(at(60)) }

function point(minutes: number, lagSeconds: number, batteryLevel: number | null) {
	return {
		lat: 45,
		lon: 6,
		accuracy: 8,
		speed: null,
		heading: null,
		batteryLevel,
		capturedAt: at(minutes),
		receivedAt: at(minutes),
		lagSeconds,
	}
}

function summary(pointCount: number, batteryLossPerHour: number | null) {
	return {
		startedAt: at(0),
		endedAt: at(40),
		pointCount,
		liveShare: 0.5,
		longestLagSeconds: 600,
		silentSeconds: 300,
		batteryLossPerHour,
		bands: [
			{ kind: 'live', from: at(0), to: at(30) },
			{ kind: 'none', from: at(30), to: at(40) },
		],
	}
}

function renderIn(node: ReactNode) {
	return render(<I18nextProvider i18n={createI18nInstance('fr')}>{node}</I18nextProvider>)
}

const renderReplay = () =>
	renderIn(<PhoneReplay person={person} phoneTitle="Téléphone" device={null} interval={interval} />)

afterEach(() => {
	replay = {}
	pages = []
	drilldownMounted.mockClear()
})

describe('PhoneReplay', () => {
	it('says it is loading, then that it failed', () => {
		replay = { isLoading: true }
		const { unmount } = renderReplay()
		expect(screen.getByText('Chargement du suivi…')).toBeTruthy()
		unmount()
		replay = { isError: true }
		renderReplay()
		expect(screen.getByText('Impossible de charger le suivi.')).toBeTruthy()
	})

	it('says there is no position, and offers no export', () => {
		replay = {
			data: {
				points: [],
				sampleEvery: 1,
				summary: null,
				episodes: [],
				...{ pauses: [], measures: [] },
				soloOutings: [],
			},
		}
		renderReplay()
		expect(screen.getByText('Aucune position sur cet intervalle.')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Exporter' })).toHaveProperty('disabled', true)
	})

	it('reads a one-point Suivi with an unknown battery', () => {
		replay = {
			data: {
				points: [point(0, 0.2, null)],
				sampleEvery: 1,
				summary: {
					...summary(1, null),
					liveShare: 1,
					longestLagSeconds: 0.2,
					silentSeconds: 0,
					bands: [],
				},
				episodes: [],
				...{ pauses: [], measures: [] },
				soloOutings: [],
			},
		}
		renderReplay()
		expect(screen.getByText('1 point sur 1')).toBeTruthy()
		expect(screen.getAllByText('moins de 1 s').length).toBeGreaterThan(0)
		expect(screen.getByText('Inconnue')).toBeTruthy()
		expect(screen.getByText('Rien à signaler sur ce suivi.')).toBeTruthy()
	})

	it('places the cursor on an episode when it is chosen', () => {
		replay = {
			data: {
				points: [point(0, 2, 90), point(10, 2, 88), point(20, 900, 85)],
				sampleEvery: 1,
				summary: summary(3, 6.3),
				episodes: [{ kind: 'gap', from: at(10), to: at(20), seconds: 600, cause: 'unknown' }],
				...{ pauses: [], measures: [] },
				soloOutings: [],
			},
		}
		renderReplay()
		const episode = screen.getByRole('button', { name: /Aucun point pendant 10 min/ })
		expect(episode.getAttribute('aria-current')).toBeNull()
		fireEvent.click(episode)
		expect(episode.getAttribute('aria-current')).toBe('true')
		expect(screen.getByText('90 % au départ, 85 % au retour')).toBeTruthy()
	})

	it('reads no raw frame until « Données brutes » is opened', () => {
		replay = { isLoading: true }
		const { container } = renderReplay()
		expect(drilldownMounted).not.toHaveBeenCalled()
		const details = container.querySelector('details') as HTMLDetailsElement
		details.open = true
		fireEvent(details, new Event('toggle'))
		expect(screen.getByTestId('raw')).toBeTruthy()
	})
})

describe('TrackingSessionList', () => {
	it('says when there is no Suivi', () => {
		pages = [{ data: { sessions: [], nextBefore: null } }]
		renderIn(<TrackingSessionList person={person} />)
		expect(screen.getByText('Aucun suivi ces 30 derniers jours.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Voir les suivis plus anciens' })).toBeNull()
	})

	it('lists a Suivi with its band, and offers older ones', () => {
		pages = [{ data: { sessions: [summary(120, 4.1)], nextBefore: at(-60) } }]
		renderIn(<TrackingSessionList person={person} />)
		expect(screen.getByRole('img', { name: '50 % des points en direct' })).toBeTruthy()
		expect(screen.getByText('10 min')).toBeTruthy()
		expect(screen.getByText('5 min')).toBeTruthy()
		expect(screen.getByText('4,1 %')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Voir les suivis plus anciens' })).toBeTruthy()
	})
})
