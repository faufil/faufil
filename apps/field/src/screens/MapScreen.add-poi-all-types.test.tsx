import { TouchableOpacity } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import {
	i18n,
	mockCreatePoiFn,
	mockData,
	mockMapUnproject,
	poiTypeFixture,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

// « Tous les types » opens a much taller sheet, which would move the reticle up
// the map: the POI goes where the reticle was when the list was opened.

type Renderer = TestRenderer.ReactTestRenderer

function poiTypes(count: number) {
	return Array.from({ length: count }, (_unused, index) => ({
		...poiTypeFixture(),
		id: `type-${index}`,
		name: `Type ${String(index).padStart(3, '0')}`,
	}))
}

async function press(renderer: Renderer, props: Record<string, unknown>) {
	await act(async () => {
		renderer.root.findByProps(props).props.onPress()
		await Promise.resolve()
	})
}

function layout(renderer: Renderer, testID: string, box: { y: number; height: number }) {
	act(() => {
		renderer.root
			.findByProps({ testID })
			.props.onLayout({ nativeEvent: { layout: { x: 0, width: 390, ...box } } })
	})
}

function buttons(renderer: Renderer, props: Record<string, unknown>) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.filter((node) => Object.entries(props).every(([key, value]) => node.props[key] === value))
}

describe('MapScreen « Ajouter un POI » through « Tous les types »', () => {
	const keyboard = () => jest.requireMock('react-native-keyboard-controller').useKeyboardState
	const unprojectAt = (offset: number) =>
		mockMapUnproject.mockImplementation(async ([x = 0, y = 0]) => [x / 100 + offset, y / 100])

	afterEach(() => {
		mockMapUnproject.mockImplementation(async () => [4.8512, 45.7531])
		keyboard().mockImplementation((select?: (state: object) => unknown) =>
			select ? select({ isVisible: false, height: 0 }) : { isVisible: false, height: 0 },
		)
	})

	function sheetHeight(renderer: Renderer, height: number) {
		act(() => {
			renderer.root.findAllByProps({ testID: 'map-sheet' })[0]?.props.onLayout({
				nativeEvent: { layout: { x: 0, y: 900 - height, width: 390, height } },
			})
		})
	}

	function reticleAt(renderer: Renderer) {
		const [wrapperStyle, position] = renderer.root.findByProps({ testID: 'map-reticle' }).props
			.style
		return {
			x: position.left + wrapperStyle.width / 2,
			y: position.top + wrapperStyle.height / 2,
		}
	}

	async function aimThenOpenList() {
		mockData.poiTypes = poiTypes(6)
		unprojectAt(0)
		const { renderer } = await renderMapScreen(readingFixture())
		layout(renderer, 'map-screen-root', { y: 0, height: 900 })
		layout(renderer, 'map-container', { y: 0, height: 900 })
		await press(renderer, { testID: 'map-add-poi' })
		sheetHeight(renderer, 300)
		const aimed = reticleAt(renderer)
		await press(renderer, { testID: 'add-poi-all-types', accessibilityRole: 'button' })
		sheetHeight(renderer, 765)
		return { renderer, aimed }
	}

	async function chooseFromList(renderer: Renderer, name: string) {
		await act(async () => {
			buttons(renderer, { accessibilityLabel: name })[0]?.props.onPress()
			await Promise.resolve()
		})
	}

	async function create(renderer: Renderer) {
		await press(renderer, { testID: 'poi-form-submit', accessibilityRole: 'button' })
	}

	it('creates the POI at the point aimed at before the list opened', async () => {
		const { renderer, aimed } = await aimThenOpenList()
		expect(renderer.root.findAllByProps({ testID: 'map-reticle' })).toHaveLength(0)

		await chooseFromList(renderer, 'Type 005')
		await create(renderer)

		expect(mockMapUnproject).toHaveBeenCalledTimes(1)
		expect(mockCreatePoiFn).toHaveBeenCalledWith(
			expect.objectContaining({ lon: aimed.x / 100, lat: aimed.y / 100, poiTypeId: 'type-5' }),
			expect.anything(),
		)
	})

	it('keeps that point with the search keyboard open and the map moved', async () => {
		const { renderer, aimed } = await aimThenOpenList()
		keyboard().mockImplementation((select: (state: object) => unknown) =>
			select({ isVisible: true, height: 300 }),
		)
		act(() => {
			renderer.root
				.findByProps({ accessibilityLabel: i18n.t('field.addPoi.search') })
				.props.onChangeText('005')
		})
		// The map moves under the list: the same screen point is now somewhere else.
		unprojectAt(10)

		await chooseFromList(renderer, 'Type 005')
		await create(renderer)

		expect(mockCreatePoiFn).toHaveBeenCalledWith(
			expect.objectContaining({ lon: aimed.x / 100, lat: aimed.y / 100 }),
			expect.anything(),
		)
	})

	it('aims again once back to the first four', async () => {
		const { renderer } = await aimThenOpenList()
		await press(renderer, { testID: 'add-poi-back', accessibilityRole: 'button' })
		sheetHeight(renderer, 300)
		unprojectAt(10)
		const aimed = reticleAt(renderer)

		await press(renderer, { accessibilityLabel: 'Type 000', testID: 'add-poi-quick-type' })
		await create(renderer)

		expect(mockCreatePoiFn).toHaveBeenCalledWith(
			expect.objectContaining({ lon: aimed.x / 100 + 10, lat: aimed.y / 100 }),
			expect.anything(),
		)
	})
})
