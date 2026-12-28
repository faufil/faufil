import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import { StyleSheet, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import type { ResponderSoloOuting } from '../../hooks/useResponderSoloOutings'
import { formatClockTime } from '../../lib/format-clock-time'
import type { ColorScheme } from '../../theme'
import { lightOnlyColors, withScheme } from '../../theme/dark-render.test-harness'
import { themeColors } from '../../theme/tokens'
import { AlertsList } from './AlertsList'

// (screen 06): the « Sorties en solo » section of the Alertes tab.
const NOW = Date.now()
const MINUTE = 60_000
const OP = '11111111-1111-4111-8111-111111111111'

function outing(overrides: Partial<ResponderSoloOuting> = {}): ResponderSoloOuting {
	// The dates arrive as ISO strings: no tRPC transformer (packages/shared/CLAUDE.md).
	const iso = (offset: number) => new Date(NOW + offset * MINUTE).toISOString() as never
	return {
		id: 's1',
		operationId: OP,
		assetId: 'asset-1',
		userId: 'u1',
		startedAt: iso(-30),
		startedBy: 'u1',
		plannedEndAt: iso(180),
		checkInIntervalMinutes: 60,
		graceMinutes: 5,
		signalLostMinutes: 30,
		nextCheckInDueAt: iso(30),
		noNetworkUntil: null,
		lastCheckInAt: null,
		noMovementMinutes: null,
		stillSince: null,
		lastMotionSignalAt: null,
		endedAt: null,
		endedBy: null,
		userName: 'Rose Amblard',
		assetName: 'Guet Pas de Bret',
		checkInDueAt: iso(30),
		lastLat: 44.8,
		lastLon: 5.5,
		...overrides,
	}
}

async function render(
	{ soloOutings, alerts = [] }: { soloOutings: ResponderSoloOuting[]; alerts?: unknown[] },
	{ language = 'fr', scheme }: { language?: 'fr' | 'en'; scheme?: ColorScheme } = {},
) {
	const i18n = createI18nInstance(language)
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
	const onLocate = jest.fn()
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<AlertsList
						alerts={alerts as never}
						soloOutings={soloOutings}
						loading={false}
						failed={false}
						updatedAt={null}
						liaisonLost={false}
						me={null}
						ringer={{ kind: 'rings' }}
						actions={{ busy: false, failedId: null } as never}
						select={jest.fn()}
						onLocate={onLocate}
					/>
				</I18nextProvider>,
			),
		)
	})
	return { renderer, onLocate }
}

const texts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root
		.findAllByType(Text)
		.map((node) => [node.props.children].flat().join(''))
		.join(' | ')

const clock = (offset: number, language = 'fr') =>
	formatClockTime(new Date(NOW + offset * MINUTE), language)

describe('AlertsList, Sorties en solo', () => {
	it('shows no section without a Sortie', async () => {
		const { renderer } = await render({ soloOutings: [] })
		expect(texts(renderer)).not.toContain('Sorties en solo')
		expect(renderer.root.findAllByProps({ testID: 'solo-outings' })).toHaveLength(0)
	})

	it('lists the person, the Moyen and the Check-in time, in the order given', async () => {
		const { renderer } = await render({
			soloOutings: [
				outing(),
				outing({
					id: 's2',
					userName: 'Paul Arnaud',
					assetName: '4x4 Châtillon',
					checkInDueAt: new Date(NOW + 55 * MINUTE).toISOString() as never,
				}),
			],
		})
		const shown = texts(renderer)
		expect(shown).toContain(
			`Sorties en solo | Rose Amblard | Guet Pas de Bret | Check-in | ${clock(30)} | Paul Arnaud | 4x4 Châtillon | Check-in | ${clock(55)}`,
		)
	})

	it('sits under the Alertes in progress and above « Terminées récemment »', async () => {
		const alert = (id: string, state: string) => ({
			id,
			operationId: OP,
			assetId: 'asset-2',
			userId: 'u2',
			cause: 'battery_low',
			state,
			openedAt: new Date(NOW - 60 * MINUTE),
			closedAt: state === 'closed' ? new Date(NOW - 10 * MINUTE) : null,
			closeReason: state === 'closed' ? 'recharged' : null,
			acknowledgedAt: null,
			acknowledgedBy: null,
			lastLat: null,
			lastLon: null,
			assetName: '4x4 Die',
			userName: null,
			acknowledgedByName: null,
		})
		const { renderer } = await render({
			soloOutings: [outing()],
			alerts: [alert('a1', 'open'), alert('a2', 'closed')],
		})
		const shown = texts(renderer)
		const at = (label: string) => shown.indexOf(label)
		expect(at('En cours')).toBeGreaterThanOrEqual(0)
		expect(at('En cours')).toBeLessThan(at('Sorties en solo'))
		expect(at('Sorties en solo')).toBeLessThan(at('Terminées récemment'))
	})

	it('says « Sans réseau jusqu’à » in place of the Moyen during an announced absence', async () => {
		const until = new Date(NOW + 90 * MINUTE).toISOString() as never
		const { renderer } = await render({
			soloOutings: [outing({ noNetworkUntil: until, checkInDueAt: until })],
		})
		const shown = texts(renderer)
		expect(shown).toContain(`Sans réseau jusqu’à ${clock(90)}`)
		expect(shown).not.toContain('Guet Pas de Bret')
	})

	it('says « Check-in attendu » in amber once the deadline has passed', async () => {
		const { renderer } = await render({
			soloOutings: [outing({ checkInDueAt: new Date(NOW - 2 * MINUTE).toISOString() as never })],
		})
		const label = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.children === 'Check-in attendu')
		expect(label).toBeDefined()
		expect(StyleSheet.flatten(label?.props.style).color).toBe(themeColors.light.warningText)
	})

	it('keeps the Moyen name once the account is deleted', async () => {
		const { renderer } = await render({ soloOutings: [outing({ userId: null, userName: null })] })
		expect(texts(renderer)).toContain('Sorties en solo | Guet Pas de Bret | Check-in')
	})

	it('shows the Moyen on the Map, and is not a button without a position', async () => {
		const { renderer, onLocate } = await render({
			soloOutings: [outing(), outing({ id: 's2', lastLat: null, lastLon: null })],
		})
		const row = renderer.root.findByProps({ testID: 'solo-outing-s1' })
		expect(row.props.accessibilityRole).toBe('button')
		await act(async () => row.props.onPress())
		expect(onLocate).toHaveBeenCalledWith({ id: 's1', lat: 44.8, lon: 5.5 })

		const still = renderer.root.findByProps({ testID: 'solo-outing-s2' })
		expect(still.props.onPress).toBeUndefined()
		expect(still.props.accessibilityRole).toBeUndefined()
	})

	it('reads in English, and uses only dark colors in the dark theme', async () => {
		const { renderer } = await render({ soloOutings: [outing()] }, { language: 'en' })
		expect(texts(renderer)).toContain(
			`Solo outings | Rose Amblard | Guet Pas de Bret | Check-in | ${clock(30, 'en')}`,
		)

		const dark = await render({ soloOutings: [outing()] }, { scheme: 'dark' })
		expect(lightOnlyColors(dark.renderer.root.findByProps({ testID: 'solo-outings' }))).toEqual([])
	})
})
