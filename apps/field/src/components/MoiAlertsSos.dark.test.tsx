import { createI18nInstance } from '@faufil/i18n'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

const mockGetState = jest.fn()
jest.mock('../lib/notifications', () => ({
	getCriticalAlertState: () => mockGetState(),
	requestCriticalAlertPermission: () => Promise.resolve(),
}))
jest.mock('../lib/notifications/reminder-health', () => ({
	openExactAlarmSettings: async () => undefined,
}))

import { themeColors } from '../theme'
import { lightOnlyColors, paintsDarkSurface, withScheme } from '../theme/dark-render.test-harness'
import { AssetRow } from './AssetRow'
import { CriticalAlertsCard } from './CriticalAlertsCard'
import { ExactAlarmBanner } from './ExactAlarmBanner'
import { MissionBanner } from './MissionBanner'
import { SoloChipRow } from './SoloChipRow'
import { SosBanner } from './SosBanner'
import { SosOverlay } from './SosOverlay'
import { StatusDrawer } from './StatusDrawer'
import { StatusHeroCard } from './StatusHeroCard'
import { Text } from './Text'

// The Moi tab, the Alertes, the SOS and the Sortie en solo, rendered in the dark
// theme: no color that belongs to the light theme only may remain. The Moyen sheet and the
// « no Moyen » prompts: ChangeAssetSheet.test.tsx, ChangeAssetSheet.choose.test.tsx.

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let mounted: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	await act(async () => mounted?.unmount())
	mounted = null
})

async function renderDark(element: ReactElement) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			withScheme('dark', <I18nextProvider i18n={i18n}>{element}</I18nextProvider>),
		)
	})
	mounted = renderer
	return renderer
}

const noop = () => {}

const statuses = [
	{ id: 's-av', code: 'available' as const, label: null, color: '#22c55e' },
	{ id: 's-un', code: 'unavailable' as const, label: null, color: '#f59e0b' },
	{ id: 's-oos', code: 'out_of_service' as const, label: null, color: '#ef4444' },
]

const drawer = () => (
	<StatusDrawer
		visible
		onClose={noop}
		statuses={statuses}
		currentCode="available"
		onSelectStatusId={noop}
		onConfirmOutOfService={noop}
	/>
)

const cases: Array<[string, () => ReactElement]> = [
	[
		'AssetRow, with a position',
		() => (
			<AssetRow
				name="Alpha 1"
				icon="Car"
				statusColor="#22c55e"
				statusLabel="Disponible"
				crewLine="Alex"
				noPositionLabel="Sans position"
				showOnMapHint="Voir sur la carte"
				onShowOnMap={noop}
			/>
		),
	],
	['CriticalAlertsCard', () => <CriticalAlertsCard />],
	['ExactAlarmBanner, boxed', () => <ExactAlarmBanner boxed />],
	[
		'MissionBanner',
		() => (
			<MissionBanner
				icon="Flag"
				eyebrow="Destination"
				title="Poste de secours"
				distanceLabel="1,2 km"
				etaLabel="~4 min"
				onPress={noop}
				routeLabel="Voir le trajet"
				onPressRoute={noop}
			/>
		),
	],
	[
		'SoloChipRow, one chip selected',
		() => (
			<SoloChipRow label="Durée" options={[30, 60]} value={60} onChange={noop} testID="chips" />
		),
	],
	[
		'SosBanner, sent',
		() => (
			<SosBanner
				view={{ kind: 'sent', alertId: 'a1' }}
				liftFailed={false}
				onLift={noop}
				onDismissRefused={noop}
			/>
		),
	],
	[
		'SosOverlay, holding',
		() => (
			<SosOverlay
				phase={{ kind: 'holding', secondsLeft: 2 }}
				buttonFrame={{ x: 0, y: 0, width: 76, height: 52 }}
			/>
		),
	],
	[
		'SosOverlay, sent',
		() => <SosOverlay phase={{ kind: 'triggered', delivery: 'sent' }} buttonFrame={null} />,
	],
	['StatusDrawer', drawer],
	[
		'StatusHeroCard, paused',
		() => (
			<StatusHeroCard
				label="Indisponible"
				color="#f59e0b"
				code="unavailable"
				description="En pause"
				onOpenDrawer={noop}
				onResume={noop}
				onSetAvailable={noop}
			/>
		),
	],
]

describe('Moi tab, Alertes, SOS and Sortie en solo in the dark theme', () => {
	beforeEach(() => mockGetState.mockResolvedValue('not-determined'))

	it.each(cases)('%s paints only dark colors', async (_name, element) => {
		const renderer = await renderDark(element())
		expect(renderer.toJSON()).not.toBeNull()
		expect(lightOnlyColors(renderer.root)).toEqual([])
	})

	it('paints the status drawer on the dark card', async () => {
		const renderer = await renderDark(drawer())
		expect(paintsDarkSurface(renderer.root)).toBe(true)
	})

	it('writes a dark Status label in foreground on the dark card, the dot keeps its color', async () => {
		const renderer = await renderDark(
			<StatusHeroCard
				label="Engagé"
				color="#1e3a8a"
				code="active"
				description="En mission"
				onOpenDrawer={noop}
				onResume={noop}
				onSetAvailable={noop}
			/>,
		)
		const label = renderer.root.findAllByType(Text).find((node) => node.props.children === 'Engagé')
		expect(label?.props.style).toContainEqual({ color: themeColors.dark.foreground })
		const dot = renderer.root.findAll(
			(node) =>
				typeof node.type === 'string' &&
				[node.props.style].flat().some((style) => style?.backgroundColor === '#1e3a8a'),
		)
		expect(dot.length).toBeGreaterThan(0)
	})
})
