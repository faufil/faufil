import { createI18nInstance } from '@faufil/i18n'
import type { ComponentProps } from 'react'
import { I18nextProvider } from 'react-i18next'
import { AccessibilityInfo } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { DestinationCard } from './DestinationCard'
import { useAnnounceRouteDeviation } from './RouteDeviationBanner'
import { Text } from './Text'

// Screen 10: off the route without network, in the destination card.

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

type Props = ComponentProps<typeof DestinationCard>
const props = (deviation: { distanceMeters: number } | null): Props => ({
	icon: 'Package',
	poiName: 'Bois du Haut',
	address: null,
	eyebrow: 'En route',
	distanceLabel: '1,3 km',
	etaLabel: '48 min',
	navigation: { maneuver: null, deviation },
	onOpen: jest.fn(),
	onStartNavigation: jest.fn(),
	onStopNavigation: jest.fn(),
})

const mounted: TestRenderer.ReactTestRenderer[] = []
afterEach(() => {
	for (const renderer of mounted.splice(0)) act(() => renderer.unmount())
	jest.restoreAllMocks()
})

const tree = (p: Props) => (
	<I18nextProvider i18n={i18n}>
		<DestinationCard {...p} />
	</I18nextProvider>
)
const texts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.filter((child): child is string => typeof child === 'string')

describe('off the route without network', () => {
	it('says how far the route is, that it comes back with the network, and hides the time', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(tree(props({ distanceMeters: 250 })))
		})
		mounted.push(renderer)
		expect(texts(renderer)).toEqual(
			expect.arrayContaining(['À 250 m du tracé', 'Nouveau calcul au retour du réseau', '1,3 km']),
		)
		expect(texts(renderer).join('|')).not.toContain('48 min')
	})

	it('is said once by a screen reader each time the crew leaves the route', () => {
		const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
		function Probe({ offRoute }: { offRoute: boolean }) {
			useAnnounceRouteDeviation(offRoute)
			return null
		}
		const probe = (offRoute: boolean) => (
			<I18nextProvider i18n={i18n}>
				<Probe offRoute={offRoute} />
			</I18nextProvider>
		)
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(probe(true))
		})
		mounted.push(renderer)
		// Each new position keeps the crew off the route: nothing more is said.
		for (let i = 0; i < 3; i++) act(() => renderer.update(probe(true)))
		expect(announce).toHaveBeenCalledTimes(1)
		expect(announce).toHaveBeenCalledWith('Hors du tracé. Nouveau calcul au retour du réseau.')
		act(() => renderer.update(probe(false)))
		act(() => renderer.update(probe(true)))
		expect(announce).toHaveBeenCalledTimes(2)
	})

	it('gives the instructions and the time back on the route', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(tree(props({ distanceMeters: 250 })))
		})
		mounted.push(renderer)
		await act(() => renderer.update(tree(props(null))))
		expect(renderer.root.findAll((n) => n.props.testID === 'route-deviation-banner')).toHaveLength(
			0,
		)
		expect(texts(renderer).join('|')).toContain('48 min')
	})
})
