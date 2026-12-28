import { createI18nInstance } from '@faufil/i18n'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { BackHandler, TouchableOpacity } from 'react-native'
import { KeyboardStickyView } from 'react-native-keyboard-controller'
import TestRenderer, { act } from 'react-test-renderer'

import { CreatePoiFlowSheet } from './CreatePoiFlowSheet'
import { PoiTypeList } from './PoiTypeList'

jest.mock('../lib/accessibility-focus', () => {
	const actual = jest.requireActual('../lib/accessibility-focus')
	return { ...actual, focusElement: jest.fn() }
})

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
	jest.restoreAllMocks()
})

async function render(element: ReactElement) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>)
	})
	activeRenderer = renderer
	return renderer
}

const EAU = {
	id: 'type-eau',
	name: 'Point d’eau',
	color: '#0e7490',
	icon: 'Droplet' as const,
	dangerous: false,
}

const onClose = jest.fn()

function sheet() {
	return (
		<CreatePoiFlowSheet
			visible
			poiType={EAU}
			name="Point d’eau"
			dangerous={false}
			isPending={false}
			onChangeName={jest.fn()}
			onChangeDangerous={jest.fn()}
			onRequestTypeChange={jest.fn()}
			onSubmit={jest.fn()}
			onClose={onClose}
		/>
	)
}

function bubbles(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findAllByProps({ testID: 'help-tip-bubble' })
}

function helpButton(renderer: TestRenderer.ReactTestRenderer) {
	const button = renderer.root
		.findAllByType(TouchableOpacity)
		.find((node) => node.props.testID === 'help-tip-button')
	if (!button) throw new Error('no « ? » button')
	return button
}

// What a real tap does: the touch starts (bubbling to the form), then the press fires.
async function tap(renderer: TestRenderer.ReactTestRenderer, node: TestRenderer.ReactTestInstance) {
	const form = renderer.root.findAll(
		(candidate) => typeof candidate.props.onTouchStart === 'function',
	)[0]
	await act(() => {
		form?.props.onTouchStart()
		node.props.onPress?.()
	})
}

describe('« Dangereux » and its « ? »', () => {
	it('opens « Les itinéraires l’évitent. » and closes on a second tap', async () => {
		const renderer = await render(sheet())
		expect(bubbles(renderer)).toHaveLength(0)

		await tap(renderer, helpButton(renderer))
		expect(bubbles(renderer).length).toBeGreaterThan(0)
		expect(JSON.stringify(renderer.toJSON())).toContain('Les itinéraires l’évitent.')

		await tap(renderer, helpButton(renderer))
		expect(bubbles(renderer)).toHaveLength(0)
	})

	it('closes on a tap elsewhere in the sheet', async () => {
		const renderer = await render(sheet())
		await tap(renderer, helpButton(renderer))

		const nameInput = renderer.root.findByProps({
			accessibilityLabel: 'Nom',
			placeholder: 'Point d’eau',
		})
		await tap(renderer, nameInput)
		expect(bubbles(renderer)).toHaveLength(0)
	})

	it('closes on Back, which then leaves the sheet open', async () => {
		const handlers: (() => boolean)[] = []
		jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
			handlers.push(handler as () => boolean)
			return { remove: jest.fn() }
		})
		onClose.mockClear()
		const renderer = await render(sheet())
		await tap(renderer, helpButton(renderer))

		await act(() => {
			expect(handlers.at(-1)?.()).toBe(true)
		})
		expect(bubbles(renderer)).toHaveLength(0)
		expect(onClose).not.toHaveBeenCalled()
	})
})

describe('the keyboard', () => {
	// The sheet rides on top of the keyboard, so neither the name nor « Créer » is covered.
	it('keeps the form above the keyboard', async () => {
		const renderer = await render(sheet())
		expect(renderer.root.findByType(KeyboardStickyView).props.enabled).toBe(true)
	})
})

describe('PoiTypeList', () => {
	it('finds a type whatever its accents and case', async () => {
		const types = [
			{ ...EAU, id: 'a', name: 'Château d’eau' },
			{ ...EAU, id: 'b', name: 'Poste de secours' },
		]
		const renderer = await render(<PoiTypeList poiTypes={types} onSelect={jest.fn()} />)
		const search = renderer.root.findByProps({
			accessibilityLabel: 'Rechercher un type',
			autoCorrect: false,
		})

		await act(() => {
			search.props.onChangeText('CHATEAU')
		})
		const labels = renderer.root
			.findAllByType(TouchableOpacity)
			.map((node) => node.props.accessibilityLabel)
		expect(labels).toEqual(['Château d’eau'])
	})
})
