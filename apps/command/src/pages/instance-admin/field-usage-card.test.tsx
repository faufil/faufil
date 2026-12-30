import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

// A band of three numbers and the versions in bars: the App Terrain usage on the Terrain tab.
let usage: unknown
let isError = false

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: usage, isLoading: false, isError }),
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		instanceAdmin: { getFieldUsage: { queryOptions: () => ({}) } },
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { TooltipProvider } = await import('@/components/ui/tooltip')
const { FieldUsageCard, versionsByUse } = await import('./field-usage-card')

const NO_ALERTS = ['sos', 'check_in_missed', 'signal_lost', 'battery_low'].map((cause) => ({
	cause,
	real: 0,
	training: 0,
}))

function renderCard() {
	return render(
		<I18nextProvider i18n={createI18nInstance('fr')}>
			<TooltipProvider>
				<FieldUsageCard />
			</TooltipProvider>
		</I18nextProvider>,
	)
}

afterEach(() => {
	usage = undefined
	isError = false
})

describe('versionsByUse', () => {
	it('adds both platforms together and puts the most used version first', () => {
		expect(
			versionsByUse([
				{ platform: 'android', appVersion: '1.59.0', people: 4 },
				{ platform: 'ios', appVersion: '1.60.0', people: 3 },
				{ platform: 'android', appVersion: '1.60.0', people: 15 },
				{ platform: 'ios', appVersion: '1.57.0', people: 4 },
			]),
		).toEqual([
			{ version: '1.60.0', count: 18 },
			{ version: '1.59.0', count: 4 },
			{ version: '1.57.0', count: 4 },
		])
	})
})

describe('FieldUsageCard', () => {
	it('says when the numbers cannot be loaded', () => {
		isError = true
		renderCard()
		expect(
			screen.getByText("Impossible de charger l'usage de l'App Terrain. Réessayez."),
		).toBeTruthy()
	})

	it('shows zeros when nothing happened, not an error', async () => {
		usage = {
			people: { last30Days: 0, last7Days: 0 },
			versions: [],
			soloOutings: { real: 0, training: 0 },
			alerts: NO_ALERTS,
		}
		renderCard()

		expect(within(screen.getByTestId('field-usage-people')).getByText('0')).toBeTruthy()
		const solo = screen.getByTestId('field-usage-solo-outings')
		expect(within(solo).getByText('0')).toBeTruthy()
		expect(within(solo).getByText('sur 30 jours')).toBeTruthy()
		expect(within(screen.getByTestId('field-usage-alerts')).getByText('0')).toBeTruthy()
		const versions = screen.getByTestId('field-usage-versions')
		expect(within(versions).getByText('Aucun envoi sur 30 jours')).toBeTruthy()
		fireEvent.focus(within(versions).getByText("Versions de l'app"))
		expect(
			(
				await screen.findAllByText(
					'Les versions trop anciennes pour envoyer leur journal ne sont pas comptées.',
				)
			).length,
		).toBeGreaterThan(0)
	})

	it('shows people, totals with training apart, and versions by use', () => {
		usage = {
			people: { last30Days: 27, last7Days: 19 },
			versions: [
				{ platform: 'android', appVersion: '1.60', people: 18 },
				{ platform: 'ios', appVersion: '1.59', people: 6 },
				{ platform: 'android', appVersion: '1.57', people: 3 },
			],
			soloOutings: { real: 40, training: 2 },
			alerts: NO_ALERTS.map((row) =>
				row.cause === 'sos' ? { ...row, real: 1, training: 2 } : row,
			),
		}
		renderCard()

		const people = screen.getByTestId('field-usage-people')
		expect(within(people).getByText('27')).toBeTruthy()
		expect(within(people).getByText('19 sur 7 jours')).toBeTruthy()
		const solo = screen.getByTestId('field-usage-solo-outings')
		expect(within(solo).getByText('42')).toBeTruthy()
		expect(within(solo).getByText('sur 30 jours, dont 2 en Entraînement')).toBeTruthy()
		const alerts = screen.getByTestId('field-usage-alerts')
		expect(within(alerts).getByText('3')).toBeTruthy()
		expect(within(alerts).getByText('dont 2 en Entraînement')).toBeTruthy()
		const versions = screen.getByTestId('field-usage-versions').textContent
		expect(versions).toContain('1.6018 personnes18' + '1.596 personnes6' + '1.573 personnes3')
	})
})
