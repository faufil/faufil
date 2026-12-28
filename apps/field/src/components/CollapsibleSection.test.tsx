import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { CollapsibleSection } from './CollapsibleSection'

function flatten(style: unknown): Record<string, unknown> {
	if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten))
	return (style as Record<string, unknown>) ?? {}
}

// The body wrapper's `display` flips between undefined (shown) and 'none'
// (hidden) as the disclosure toggles.
function bodyDisplay(renderer: TestRenderer.ReactTestRenderer): unknown {
	const body = renderer.root.findByProps({ testID: 'sec-body' })
	return flatten(body.props.style).display
}

function isChildMounted(renderer: TestRenderer.ReactTestRenderer): boolean {
	return renderer.root.findAllByType(Text).some((text) => text.props.children === 'secret content')
}

async function renderSection(defaultExpanded?: boolean) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			<CollapsibleSection title="Diagnostics" testID="sec" defaultExpanded={defaultExpanded}>
				<Text>secret content</Text>
			</CollapsibleSection>,
		)
	})
	return renderer
}

describe('CollapsibleSection', () => {
	it('is collapsed by default: body hidden via display:none but still mounted', async () => {
		const renderer = await renderSection()

		const toggle = renderer.root.findByProps({ testID: 'sec-toggle' })
		expect(toggle.props.accessibilityState).toEqual({ expanded: false })
		// The child stays mounted (so a disclosed control keeps its state)…
		expect(isChildMounted(renderer)).toBe(true)
		// …but its wrapper is hidden.
		expect(bodyDisplay(renderer)).toBe('none')
	})

	it('reveals the body when the header is tapped, and hides it again on a second tap', async () => {
		const renderer = await renderSection()
		const toggle = renderer.root.findByProps({ testID: 'sec-toggle' })

		await act(() => toggle.props.onPress())
		expect(renderer.root.findByProps({ testID: 'sec-toggle' }).props.accessibilityState).toEqual({
			expanded: true,
		})
		expect(bodyDisplay(renderer)).toBeUndefined()

		await act(() => toggle.props.onPress())
		expect(renderer.root.findByProps({ testID: 'sec-toggle' }).props.accessibilityState).toEqual({
			expanded: false,
		})
		expect(bodyDisplay(renderer)).toBe('none')
	})

	it('starts expanded when defaultExpanded is set', async () => {
		const renderer = await renderSection(true)

		expect(renderer.root.findByProps({ testID: 'sec-toggle' }).props.accessibilityState).toEqual({
			expanded: true,
		})
	})
})
