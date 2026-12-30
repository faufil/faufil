import { createI18nInstance } from '@faufil/i18n'
import { NavigationContext } from '@react-navigation/native'
import { Fragment, createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { MapReticle } from '../components/MapReticle'
import { cancelPointPick, startPointPick, takePickedPoint } from '../lib/map-point-pick'
import { useMapPointPick } from './MapScreen.PointPick'

const i18n = createI18nInstance('fr')
const navigate = jest.fn()
const RETICLE = { x: 200, y: 300 }
let aimed = { lat: 44.6912, lon: 5.4431 }
const aim = jest.fn(async () => aimed)
const READING = { lat: 44.68, lon: 5.45, accuracy: 5, capturedAt: new Date() }

let track: ((handler: (event: number) => void) => (event: number) => void) | null = null

function Harness({ aiming = false }: { aiming?: boolean }) {
	const pick = useMapPointPick({
		aim,
		onSheetHeight: () => {},
		reticle: RETICLE,
		lastReading: READING as never,
	})
	track = pick.track
	const reticle = pick.reticle(aiming)
	return createElement(
		Fragment,
		null,
		reticle ? createElement(MapReticle, { point: reticle }) : null,
		pick.sheet,
	)
}

const navigation = { navigate, addListener: () => () => {}, isFocused: () => true } as never
let renderer: TestRenderer.ReactTestRenderer | null = null

async function render() {
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n },
				createElement(NavigationContext.Provider, { value: navigation }, createElement(Harness)),
			),
		)
	})
	return (renderer as unknown as TestRenderer.ReactTestRenderer).root
}

const texts = (root: TestRenderer.ReactTestInstance) =>
	root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
const button = (root: TestRenderer.ReactTestInstance, testID: string) =>
	root.findAllByType(TouchableOpacity).find((node) => node.props.testID === testID)

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => {
	jest.clearAllMocks()
	aimed = { lat: 44.6912, lon: 5.4431 }
})

afterEach(async () => {
	if (renderer) await act(() => renderer?.unmount())
	renderer = null
	cancelPointPick()
	takePickedPoint()
})

describe('« Choisir sur la carte » on the Map', () => {
	it('shows nothing unless Messages asked', async () => {
		const root = await render()
		expect(root.findAllByType(MapReticle)).toHaveLength(0)
		expect(root.findAllByProps({ testID: 'point-pick-sheet' })).toHaveLength(0)
	})

	it('aims with the reticle and shows the coordinates under it, and how far', async () => {
		startPointPick()
		const root = await render()
		expect(root.findByType(MapReticle).props.point).toEqual(RETICLE)
		expect(texts(root)).toEqual(expect.arrayContaining(['44.69120, 5.44310', 'à 1,4 km']))
	})

	it('follows the map as it moves', async () => {
		startPointPick()
		const root = await render()
		aimed = { lat: 44.7, lon: 5.46 }
		const handler = jest.fn()
		await act(async () => track?.(handler)(1))
		expect(handler).toHaveBeenCalledWith(1)
		expect(texts(root)).toContain('44.70000, 5.46000')
	})

	it('« Joindre ce point » hands the aimed point to Messages', async () => {
		startPointPick()
		const root = await render()
		await act(async () => button(root, 'point-pick-attach')?.props.onPress())
		expect(navigate).toHaveBeenCalledWith('Messages')
		let picked: ReturnType<typeof takePickedPoint> = null
		await act(async () => {
			picked = takePickedPoint()
		})
		expect(picked).toEqual({ lat: 44.6912, lon: 5.4431 })
	})

	it('« Annuler » returns to Messages with nothing joined', async () => {
		startPointPick()
		const root = await render()
		await act(async () => button(root, 'point-pick-cancel')?.props.onPress())
		expect(navigate).toHaveBeenCalledWith('Messages')
		expect(takePickedPoint()).toBeNull()
		expect(root.findAllByType(MapReticle)).toHaveLength(0)
	})
})
