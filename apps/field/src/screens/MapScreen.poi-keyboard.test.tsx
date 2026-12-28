import { Keyboard, TextInput } from 'react-native'
import type TestRenderer from 'react-test-renderer'
import { act } from 'react-test-renderer'

import { MapSheet } from '../components/MapSheet'
import {
	i18n,
	mockCreatePoiFn,
	mockData,
	poiTypeFixture,
	readingFixture,
	renderMapScreen,
} from './MapScreen.test-harness'

// On Android the keyboard stayed open over the map after « Créer »: closing it
// only works while the focused field is still mounted. Each test records, at every
// `Keyboard.dismiss()`, whether a text field was still on screen.

type Renderer = TestRenderer.ReactTestRenderer

let renderer: Renderer
let fieldMountedAtDismiss: boolean[]

function textFieldCount() {
	return renderer.root.findAllByType(TextInput).length
}

beforeEach(() => {
	fieldMountedAtDismiss = []
	jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {
		fieldMountedAtDismiss.push(textFieldCount() > 0)
	})
})

afterEach(() => {
	jest.restoreAllMocks()
})

async function press(props: Record<string, unknown>) {
	await act(async () => {
		renderer.root.findByProps(props).props.onPress()
		await Promise.resolve()
	})
}

async function openForm() {
	;({ renderer } = await renderMapScreen(readingFixture()))
	await press({ testID: 'map-add-poi' })
	await press({ accessibilityLabel: poiTypeFixture().name, testID: 'add-poi-quick-type' })
	expect(textFieldCount()).toBeGreaterThan(0)
	fieldMountedAtDismiss = []
}

async function openAllTypes() {
	mockData.poiTypes = Array.from({ length: 5 }, (_unused, index) => ({
		...poiTypeFixture(),
		id: `type-${index}`,
		name: `Type ${index}`,
	}))
	;({ renderer } = await renderMapScreen(readingFixture()))
	await press({ testID: 'map-add-poi' })
	await press({ testID: 'add-poi-all-types', accessibilityRole: 'button' })
	expect(
		renderer.root.findAllByProps({ accessibilityLabel: i18n.t('field.addPoi.search') }).length,
	).toBeGreaterThan(0)
	fieldMountedAtDismiss = []
}

function expectDismissedWhileFieldMounted() {
	expect(fieldMountedAtDismiss.length).toBeGreaterThan(0)
	expect(fieldMountedAtDismiss.every(Boolean)).toBe(true)
}

describe('MapScreen « Nouveau POI » closes the keyboard', () => {
	it('on « Créer », and creates the POI once', async () => {
		await openForm()
		await press({ testID: 'poi-form-submit', accessibilityRole: 'button' })

		expectDismissedWhileFieldMounted()
		expect(mockCreatePoiFn).toHaveBeenCalledTimes(1)
		expect(textFieldCount()).toBe(0)
	})

	it('on « Annuler »', async () => {
		await openForm()
		await press({ testID: 'poi-form-cancel', accessibilityRole: 'button' })

		expectDismissedWhileFieldMounted()
		expect(mockCreatePoiFn).not.toHaveBeenCalled()
	})

	// A drag down and Android's Back both end in the sheet's `onClose` (MapSheet.test.tsx).
	it('when the sheet is closed', async () => {
		await openForm()
		const sheet = renderer.root.findAllByType(MapSheet).find((node) => node.props.visible)
		await act(async () => sheet?.props.onClose())

		expectDismissedWhileFieldMounted()
		expect(textFieldCount()).toBe(0)
	})

	it('on « Changer de type »', async () => {
		await openForm()
		await press({
			accessibilityLabel: i18n.t('field.poiForm.changeType'),
			accessibilityRole: 'button',
		})

		expectDismissedWhileFieldMounted()
	})

	it('when a type is picked in « Tous les types »', async () => {
		await openAllTypes()
		await press({ accessibilityLabel: 'Type 4', accessibilityRole: 'button' })

		expectDismissedWhileFieldMounted()
		// The search field is gone, the name field of the form took its place.
		expect(
			renderer.root.findAllByProps({ accessibilityLabel: i18n.t('field.poiForm.name') }).length,
		).toBeGreaterThan(0)
	})

	it('when going back from « Tous les types »', async () => {
		await openAllTypes()
		await press({ testID: 'add-poi-back', accessibilityRole: 'button' })

		expectDismissedWhileFieldMounted()
	})
})
