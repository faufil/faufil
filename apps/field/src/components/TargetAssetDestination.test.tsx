import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import type { FieldOutboxApi } from '../hooks/useFieldOutbox'
import type { TargetAssetTrip } from '../hooks/useTargetAssetDestination'
import { MissionBanner } from './MissionBanner'
import { TargetAssetDestinationBanner } from './TargetAssetDestination'

const mockPoiDestinationSheet = jest.fn((_props: unknown) => null)
jest.mock('./PoiDestinationSheet', () => ({
	PoiDestinationSheet: (props: unknown) => mockPoiDestinationSheet(props),
}))

const i18n = createI18nInstance('fr')
const outbox = { entries: [], submit: jest.fn() } as unknown as FieldOutboxApi

function tripFixture(target: { lat: number; lon: number } | null): TargetAssetTrip {
	return {
		destination: {
			id: 'dispatch-2',
			targetAssetId: 'asset-2',
			targetAssetName: 'VSAV 2',
			targetAssetTypeName: 'VSAV',
			icon: 'Ambulance',
			color: '#d32f2f',
			acknowledgedAt: null,
			arrivedAt: null,
		},
		target,
		title: 'Rejoindre VSAV 2',
		positionLabel: target ? 'Position il y a 1 min' : 'Position inconnue',
		distanceLabel: target ? '1,1 km' : null,
		etaLabel: null,
	} as unknown as TargetAssetTrip
}

function render(trip: TargetAssetTrip, onLocate = jest.fn()) {
	let renderer: TestRenderer.ReactTestRenderer | undefined
	act(() => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(TargetAssetDestinationBanner, {
					trip,
					operationId: 'op-1',
					outbox,
					lastReading: null,
					canUnassign: true,
					onViewRoute: jest.fn(),
					onLocate,
				}),
			),
		)
	})
	return renderer as TestRenderer.ReactTestRenderer
}

function lastSheetProps() {
	const calls = mockPoiDestinationSheet.mock.calls
	return calls[calls.length - 1]?.[0] as {
		visible: boolean
		currentTrip: { status: string }
		onLocate?: () => void
	}
}

describe('TargetAssetDestinationBanner', () => {
	it('shows the Moyen to join, its distance and the age of its position', () => {
		const renderer = render(tripFixture({ lat: 45.76, lon: 4.85 }))

		const banner = renderer.root.findByType(MissionBanner)
		expect(banner.props.title).toBe('Rejoindre VSAV 2')
		expect(banner.props.distanceLabel).toBe('1,1 km · Position il y a 1 min')
		expect(typeof banner.props.onPressRoute).toBe('function')
	})

	it('« Localiser » hands the last known position up to the map', () => {
		const onLocate = jest.fn()
		const renderer = render(tripFixture({ lat: 45.76, lon: 4.85 }), onLocate)

		act(() => renderer.root.findByType(MissionBanner).props.onPress())
		expect(lastSheetProps().visible).toBe(true)
		expect(lastSheetProps().currentTrip.status).toBe('Destination · 1,1 km · Position il y a 1 min')
		act(() => lastSheetProps().onLocate?.())

		expect(onLocate).toHaveBeenCalledWith({ id: 'asset-2', lat: 45.76, lon: 4.85 })
		expect(lastSheetProps().visible).toBe(false)
	})

	it('without a position: says so, no route, nothing to locate', () => {
		const renderer = render(tripFixture(null))

		const banner = renderer.root.findByType(MissionBanner)
		expect(banner.props.distanceLabel).toBe('Position inconnue')
		expect(banner.props.onPressRoute).toBeUndefined()
		expect(lastSheetProps().onLocate).toBeUndefined()
	})
})
