import { act } from 'react-test-renderer'

import { DestinationCard } from '../components/DestinationCard'
import {
	DESTINATION_LAT,
	DESTINATION_LON,
	destinationFixture,
	i18n,
	mockData,
	mockPoiDestinationSheet,
	readingFixture,
	renderMapScreen,
	routeFixture,
} from './MapScreen.test-harness'

// Sent to another Moyen: the map card says « Rejoindre <Moyen> ».
function targetFixture(overrides: Record<string, unknown> = {}) {
	return {
		id: 'dispatch-2',
		operationId: 'op-1',
		poiId: null,
		targetAssetId: 'asset-2',
		assetId: 'asset-mine',
		startedAt: new Date().toISOString(),
		endedAt: null,
		acknowledgedAt: null,
		arrivedAt: null,
		initialDistanceMeters: null,
		createdAt: new Date().toISOString(),
		updatedAt: new Date().toISOString(),
		targetAssetName: 'VSAV 2',
		targetAssetTypeName: 'VSAV',
		icon: 'Ambulance',
		color: '#d32f2f',
		lat: DESTINATION_LAT + 0.01,
		lon: DESTINATION_LON,
		lastCapturedAt: new Date(Date.now() - 60_000).toISOString(),
		...overrides,
	}
}

function lastSheetProps() {
	const calls = mockPoiDestinationSheet.mock.calls
	return calls[calls.length - 1]?.[0] as Record<string, unknown> & {
		poi: { name: string; typeName: string } | null
		onNavigate?: () => void
	}
}

describe('MapScreen, destination to another Moyen', () => {
	it('shows « Rejoindre VSAV 2 » with the distance and the age of its position', async () => {
		mockData.targetDestination = targetFixture()
		const { renderer } = await renderMapScreen(readingFixture())

		const card = renderer.root.findByType(DestinationCard)
		expect(card.props.poiName).toBe('Rejoindre VSAV 2')
		expect(card.props.distanceLabel).toBe('1,1 km')
		expect(card.props.etaLabel).toBe('Position il y a 1 min')
		expect(card.props.navigateBlockedReason).toBeNull()
	})

	it('follows the route computed to that Moyen', async () => {
		mockData.targetDestination = targetFixture()
		mockData.poiAssignmentRoutes = [routeFixture({ poiAssignmentId: 'dispatch-2' })] // 300 s
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findByType(DestinationCard).props.etaLabel).toBe(
			'5 min · Position il y a 1 min',
		)
	})

	it('says when the position is old, or unknown, and then cannot navigate', async () => {
		mockData.targetDestination = targetFixture({
			lastCapturedAt: new Date(Date.now() - 12 * 60_000).toISOString(),
		})
		const stale = await renderMapScreen(readingFixture())
		expect(stale.renderer.root.findByType(DestinationCard).props.etaLabel).toBe(
			'Position ancienne, il y a 12 min',
		)
		act(() => stale.renderer.unmount())

		mockData.targetDestination = targetFixture({ lat: null, lon: null, lastCapturedAt: null })
		const { renderer } = await renderMapScreen(readingFixture())
		const card = renderer.root.findByType(DestinationCard)
		expect(card.props.distanceLabel).toBeNull()
		expect(card.props.etaLabel).toBe(i18n.t('field.destination.noPosition'))
		expect(card.props.navigateBlockedReason).toBe(i18n.t('field.destination.noPosition'))
	})

	it('opens the trip sheet on the Moyen, with « Naviguer »', async () => {
		mockData.targetDestination = targetFixture()
		const { renderer } = await renderMapScreen(readingFixture())

		act(() => renderer.root.findByType(DestinationCard).props.onOpen())

		const sheet = lastSheetProps()
		expect(sheet.visible).toBe(true)
		expect(sheet.poi).toMatchObject({ name: 'VSAV 2', typeName: 'VSAV' })
		expect(sheet.assignment).toMatchObject({ id: 'dispatch-2' })
		expect(typeof sheet.onNavigate).toBe('function')
	})

	it('leaves the card to a POI destination when there is one', async () => {
		mockData.destination = destinationFixture()
		mockData.targetDestination = targetFixture()
		const { renderer } = await renderMapScreen(readingFixture())

		expect(renderer.root.findByType(DestinationCard).props.poiName).toBe('Poste de secours')
	})
})
