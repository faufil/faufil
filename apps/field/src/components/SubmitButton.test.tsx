import { createElement } from 'react'
import { ActivityIndicator, Text as RNText, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { SubmitButton } from './SubmitButton'

function render(props: Partial<React.ComponentProps<typeof SubmitButton>> = {}) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			createElement(SubmitButton, {
				label: 'Confirmer',
				onPress: () => {},
				indicatorColor: '#fff',
				style: { backgroundColor: '#123456' },
				textStyle: { color: '#fff' },
				...props,
			}),
		)
	})
	return renderer
}

// The shared "action en cours" button: five sites (PoiDestinationSheet's
// three, ChangeAssetSheet's "Demander", StatusDrawer's "Confirmer") plus
// JoinOperationScreen and CreatePoiFlowSheet's own submit all render through this
// one component now, instead of each growing its own disabled-button copy.
describe('SubmitButton', () => {
	it('renders the label and fires onPress when idle', () => {
		const onPress = jest.fn()
		const renderer = render({ onPress })

		expect(renderer.root.findAllByType(RNText).map((n) => n.props.children)).toContain('Confirmer')
		act(() => {
			renderer.root.findByProps({ onPress }).props.onPress()
		})
		expect(onPress).toHaveBeenCalledTimes(1)
	})

	it('while submitting, swaps the label for a spinner and disables the button without touching its style', () => {
		const renderer = render({ submitting: true })

		expect(renderer.root.findAllByType(RNText)).toHaveLength(0)
		expect(renderer.root.findByType(ActivityIndicator).props.color).toBe('#fff')
		const touchable = renderer.root.findByType(TouchableOpacity)
		expect(touchable.props.disabled).toBe(true)
		// A changed background during a brief in-flight window reads as
		// "forbidden", not "working" (and was the source of an earlier WCAG contrast trap):
		// the style stays exactly what the caller passed, no disabledStyle applied.
		expect(touchable.props.style).toEqual([{ backgroundColor: '#123456' }, false])
	})

	it('while durably disabled (not submitting), keeps the label, disables the button, and applies disabledStyle', () => {
		const renderer = render({ disabled: true, disabledStyle: { opacity: 0.5 } })

		expect(renderer.root.findAllByType(RNText).map((n) => n.props.children)).toContain('Confirmer')
		const touchable = renderer.root.findByType(TouchableOpacity)
		expect(touchable.props.disabled).toBe(true)
		expect(touchable.props.style).toEqual([{ backgroundColor: '#123456' }, { opacity: 0.5 }])
	})

	it('exposes accessibilityState distinguishing "busy" (submitting) from a durable "disabled"', () => {
		const idle = render()
		expect(idle.root.findByType(TouchableOpacity).props.accessibilityState).toEqual({
			disabled: false,
			busy: false,
		})

		const submitting = render({ submitting: true })
		expect(submitting.root.findByType(TouchableOpacity).props.accessibilityState).toEqual({
			disabled: true,
			busy: true,
		})

		const disabled = render({ disabled: true })
		expect(disabled.root.findByType(TouchableOpacity).props.accessibilityState).toEqual({
			disabled: true,
			busy: false,
		})
	})

	it('defaults accessibilityLabel to the label text', () => {
		const renderer = render()
		expect(renderer.root.findByType(TouchableOpacity).props.accessibilityLabel).toBe('Confirmer')
	})
})
