import { Text } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import TestRenderer, { act } from 'react-test-renderer'

import { KeyboardAvoidingComposerView } from './KeyboardAvoidingComposerView'

async function render(node: React.ReactElement) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(node)
	})
	return renderer
}

// A thin wrapper over the library's own `KeyboardAvoidingView`. The
// offset it computes is tested in KeyboardAvoidingComposerView.offset.test.tsx; real
// keyboard behavior is checked on a device, not here (§3).
describe('KeyboardAvoidingComposerView', () => {
	it('wraps its children in the library’s KeyboardAvoidingView, with the "padding" behavior', async () => {
		const renderer = await render(
			<KeyboardAvoidingComposerView>
				<Text>composer</Text>
			</KeyboardAvoidingComposerView>,
		)

		const kav = renderer.root.findByType(KeyboardAvoidingView)
		expect(kav.findByType(Text).props.children).toBe('composer')
		expect(kav.props.behavior).toBe('padding')

		await act(() => renderer.unmount())
	})

	it('forwards testID and style to the underlying view', async () => {
		const renderer = await render(
			<KeyboardAvoidingComposerView testID="composer-kav" style={{ backgroundColor: 'red' }}>
				<Text>composer</Text>
			</KeyboardAvoidingComposerView>,
		)

		const kav = renderer.root.findByType(KeyboardAvoidingView)
		expect(kav.props.testID).toBe('composer-kav')
		expect(kav.props.style).toEqual(
			expect.arrayContaining([expect.objectContaining({ backgroundColor: 'red' })]),
		)

		await act(() => renderer.unmount())
	})
})
