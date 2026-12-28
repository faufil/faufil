import { ScrollView, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { DisclosureScreen } from './DisclosureScreen'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

const mockOnContinue = jest.fn()
const mockOnLater = jest.fn()

beforeEach(() => {
	mockOnContinue.mockClear()
	mockOnLater.mockClear()
})

async function renderScreen(props: Partial<Parameters<typeof DisclosureScreen>[0]> = {}) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			<DisclosureScreen
				title="Position"
				body="Very long consent body that would overflow a small screen at a large font scale."
				continueLabel="J'ai compris, continuer"
				onContinue={mockOnContinue}
				{...props}
			/>,
		)
	})
	return renderer
}

// At a large accessibility font scale, this screen's card can exceed the
// viewport; without a ScrollView the "J'ai compris, continuer" button falls off-screen
// with no way to reach it. A ScrollView (flexGrow content) preserves today's fixed
// layout when the content fits, and only ever scrolls once it doesn't.
describe('DisclosureScreen scrolling', () => {
	it('wraps its content in a ScrollView so an oversized card remains scrollable', async () => {
		const renderer = await renderScreen()
		expect(renderer.root.findAllByType(ScrollView)).toHaveLength(1)
	})

	it('still renders the title, body and continue button inside the ScrollView', async () => {
		const renderer = await renderScreen()
		expect(JSON.stringify(renderer.toJSON())).toContain('Position')
		expect(JSON.stringify(renderer.toJSON())).toContain(
			'Very long consent body that would overflow a small screen at a large font scale.',
		)
		const scrollView = renderer.root.findByType(ScrollView)
		const continueButton = scrollView
			.findAllByType(TouchableOpacity)
			.find((el) => el.props.accessibilityLabel === "J'ai compris, continuer")
		expect(continueButton).toBeDefined()
		continueButton?.props.onPress()
		expect(mockOnContinue).toHaveBeenCalled()
	})

	it('still renders the "later" link inside the ScrollView when provided', async () => {
		const renderer = await renderScreen({ laterLabel: 'Plus tard', onLater: mockOnLater })
		const scrollView = renderer.root.findByType(ScrollView)
		const laterButton = scrollView
			.findAllByType(TouchableOpacity)
			.find((el) => el.props.accessibilityLabel === 'Plus tard')
		expect(laterButton).toBeDefined()
		laterButton?.props.onPress()
		expect(mockOnLater).toHaveBeenCalled()
	})
})
