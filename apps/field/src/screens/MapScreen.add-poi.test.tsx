import { TouchableOpacity } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { mapControlsTop } from '../lib/map-chrome-layout'
import { reticlePoint } from '../lib/reticle-point'
import {
	i18n,
	mockCreatePoiFn,
	mockData,
	mockMapUnproject,
	poiTypeFixture,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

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

async function openAddPoi(renderer: Renderer) {
	await press(renderer, { testID: 'map-add-poi' })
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

function quickTypeLabels(renderer: Renderer) {
	return buttons(renderer, { testID: 'add-poi-quick-type' }).map(
		(node) => node.props.accessibilityLabel,
	)
}

function hasAllTypesButton(renderer: Renderer) {
	return buttons(renderer, { testID: 'add-poi-all-types' }).length === 1
}

describe('MapScreen « Ajouter un POI »', () => {
	it('shows the reticle only while the sheet is open', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		expect(renderer.root.findAllByProps({ testID: 'map-reticle' })).toHaveLength(0)

		await openAddPoi(renderer)
		const reticle = renderer.root.findByProps({ testID: 'map-reticle' })
		// A sight, not a control: it must never swallow a tap meant for a marker.
		expect(reticle.props.pointerEvents).toBe('none')

		await press(renderer, { testID: 'add-poi-close', accessibilityRole: 'button' })
		expect(renderer.root.findAllByProps({ testID: 'map-reticle' })).toHaveLength(0)
	})

	it('creates the POI exactly under the reticle, with the sheet open', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		// The Tournée panel takes 100 px under the map; the sheet, 300 px from the bottom.
		layout(renderer, 'map-screen-root', { y: 0, height: 900 })
		layout(renderer, 'map-container', { y: 0, height: 800 })
		await openAddPoi(renderer)
		act(() => {
			renderer.root
				.findAllByProps({ testID: 'map-sheet' })[0]
				.props.onLayout({ nativeEvent: { layout: { x: 0, y: 600, width: 390, height: 300 } } })
		})

		const reticle = renderer.root.findByProps({ testID: 'map-reticle' })
		const [wrapperStyle, position] = reticle.props.style
		const drawnAt = {
			x: position.left + wrapperStyle.width / 2,
			y: position.top + wrapperStyle.height / 2,
		}
		// 200 px of the sheet cover the map: the reticle sits in what is left above it.
		expect(drawnAt).toEqual(
			reticlePoint({ width: 390, height: 800, visibleTop: mapControlsTop(0, 0), sheetHeight: 200 }),
		)
		expect(drawnAt.y).toBeLessThan(600)

		await press(renderer, {
			accessibilityLabel: poiTypeFixture().name,
			testID: 'add-poi-quick-type',
		})
		// The point the reticle is drawn at is the one the map turns into coordinates.
		expect(mockMapUnproject).toHaveBeenCalledWith([drawnAt.x, drawnAt.y])

		await press(renderer, { testID: 'poi-form-submit', accessibilityRole: 'button' })
		expect(mockCreatePoiFn).toHaveBeenCalledWith(
			expect.objectContaining({ lon: 4.8512, lat: 45.7531, name: poiTypeFixture().name }),
			expect.anything(),
		)
	})

	// « Tous les types » opens a taller sheet, and the search keyboard lifts it: the
	// reticle would follow both up the map. The position is the one aimed at before.
	it('goes back from « Changer de type » to the form, as it was', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openAddPoi(renderer)
		await press(renderer, {
			accessibilityLabel: poiTypeFixture().name,
			testID: 'add-poi-quick-type',
		})
		const nameField = () =>
			renderer.root.findByProps({ accessibilityLabel: i18n.t('field.poiForm.name') })
		act(() => nameField().props.onChangeText('Citerne nord'))

		await press(renderer, {
			accessibilityLabel: i18n.t('field.poiForm.changeType'),
			accessibilityRole: 'button',
		})
		await press(renderer, { testID: 'add-poi-back', accessibilityRole: 'button' })

		expect(nameField().props.value).toBe('Citerne nord')
		expect(renderer.root.findAllByProps({ testID: 'poi-form-submit' }).length).toBeGreaterThan(0)
	})

	it('closes the « ? » bubble on a tap on the map, and only that', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openAddPoi(renderer)
		await press(renderer, {
			accessibilityLabel: poiTypeFixture().name,
			testID: 'add-poi-quick-type',
		})
		const bubbles = () => renderer.root.findAllByProps({ testID: 'help-tip-bubble' })
		await press(renderer, { testID: 'help-tip-button', accessibilityRole: 'button' })
		expect(bubbles().length).toBeGreaterThan(0)

		// The touch starts on the map and bubbles up to the screen's root, which only listens.
		const root = renderer.root
			.findAllByProps({ testID: 'map-screen-root' })
			.find((node) => typeof node.props.onTouchStart === 'function')
		act(() => root?.props.onTouchStart({ nativeEvent: {} }))

		expect(bubbles()).toHaveLength(0)
		expect(renderer.root.findAllByProps({ testID: 'poi-form-submit' }).length).toBeGreaterThan(0)
		expect(mockCreatePoiFn).not.toHaveBeenCalled()
	})

	it('writes nothing when a type is picked, only on « Créer »', async () => {
		const { renderer } = await renderMapScreen(readingFixture())
		await openAddPoi(renderer)
		await press(renderer, {
			accessibilityLabel: poiTypeFixture().name,
			testID: 'add-poi-quick-type',
		})

		expect(mockCreatePoiFn).not.toHaveBeenCalled()
		expect(renderer.root.findAllByProps({ testID: 'map-reticle' })).toHaveLength(0)
	})

	it.each([
		[0, [], false],
		[4, ['Type 000', 'Type 001', 'Type 002', 'Type 003'], false],
		[5, ['Type 000', 'Type 001', 'Type 002', 'Type 003'], true],
		[300, ['Type 000', 'Type 001', 'Type 002', 'Type 003'], true],
	])(
		'with %i types, offers the first four in PC order, then « Tous les types » if more',
		async (count, labels, allTypes) => {
			mockData.poiTypes = poiTypes(count)
			const { renderer } = await renderMapScreen(readingFixture())
			await openAddPoi(renderer)

			expect(quickTypeLabels(renderer)).toEqual(labels)
			expect(hasAllTypesButton(renderer)).toBe(allTypes)
		},
	)

	it('lists all 300 types without rendering them all at once', async () => {
		mockData.poiTypes = poiTypes(300)
		const { renderer } = await renderMapScreen(readingFixture())
		await openAddPoi(renderer)
		await press(renderer, { testID: 'add-poi-all-types', accessibilityRole: 'button' })

		const rows = buttons(renderer, {}).filter((node) =>
			/^Type \d{3}$/.test(node.props.accessibilityLabel ?? ''),
		)
		expect(rows.length).toBeGreaterThan(0)
		expect(rows.length).toBeLessThan(300)
		expect(rows[0]?.props.accessibilityLabel).toBe('Type 000')
		expect(
			renderer.root.findAllByProps({ accessibilityLabel: i18n.t('field.addPoi.search') }).length,
		).toBeGreaterThan(0)
	})
})
