import { NavigationContext } from '@react-navigation/native'
import type { ReactElement } from 'react'
import { Text } from 'react-native'
import { KeyboardAvoidingView, KeyboardEvents } from 'react-native-keyboard-controller'
import TestRenderer, { act } from 'react-test-renderer'

const mockLogDiagnosticEvent = jest.fn()
jest.mock('../lib/diagnostic-log', () => ({
	logDiagnosticEvent: (...args: unknown[]) => mockLogDiagnosticEvent(...args),
}))

import { KeyboardAvoidingComposerView } from './KeyboardAvoidingComposerView'

// What `measureInWindow` answers, per view: the avoiding view itself and the wrapper
// around its children (the field's bottom edge, for the log line).
let windowY = 0
let contentBottomInWindow = 0

// React Native's jest preset gives every View instance a no-op `measureInWindow`, and
// the library's mock renders `KeyboardAvoidingView` as a plain View: replace it on the
// rendered instances.
type Measurable = {
	measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void
}

function answerMeasureInWindow(renderer: TestRenderer.ReactTestRenderer) {
	const measurable = renderer.root.findAll(
		(node) => typeof (node.instance as Partial<Measurable> | null)?.measureInWindow === 'function',
	)
	for (const node of measurable) {
		const isContent = node.props.testID === 'keyboard-composer-content'
		;(node.instance as Measurable).measureInWindow = (cb) =>
			isContent ? cb(0, windowY, 400, contentBottomInWindow - windowY) : cb(0, windowY, 400, 700)
	}
}

async function render(node: ReactElement) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(node)
	})
	answerMeasureInWindow(renderer)
	return renderer
}

function composer() {
	return (
		<KeyboardAvoidingComposerView>
			<Text>composer</Text>
		</KeyboardAvoidingComposerView>
	)
}

function avoidingView(renderer: TestRenderer.ReactTestRenderer) {
	return renderer.root.findByType(KeyboardAvoidingView)
}

async function layOut(renderer: TestRenderer.ReactTestRenderer, y: number, height = 700) {
	await act(async () => {
		avoidingView(renderer).props.onLayout({
			nativeEvent: { layout: { x: 0, y, width: 400, height } },
		})
	})
}

// The library's mock `KeyboardEvents.addListener` is a jest.fn: fire every listener
// registered for `eventName` by the component under test.
async function fireKeyboard(eventName: string, height: number) {
	const calls = (KeyboardEvents.addListener as jest.Mock).mock.calls as [
		string,
		(event: { height: number }) => void,
	][]
	await act(async () => {
		for (const [name, listener] of calls) if (name === eventName) listener({ height })
	})
}

beforeEach(() => {
	windowY = 0
	contentBottomInWindow = 0
	;(KeyboardEvents.addListener as jest.Mock).mockClear()
	mockLogDiagnosticEvent.mockClear()
})

// These tests check the offset this view computes and hands to the library.
// Whether the field ends up above the keyboard is only visible on a real phone.
describe('KeyboardAvoidingComposerView offset', () => {
	// `automaticOffset` read the position from the native view, which on Android
	// can still be at its old place (or detached, y = 0) when `onLayout` fires.
	it('passes the window position minus the onLayout y as keyboardVerticalOffset, without automaticOffset', async () => {
		const renderer = await render(composer())
		windowY = 162
		await layOut(renderer, 72)

		const kav = avoidingView(renderer)
		expect(kav.props.keyboardVerticalOffset).toBe(90)
		expect(kav.props.automaticOffset).toBeFalsy()

		await act(() => renderer.unmount())
	})

	it('measures again when the keyboard opens, so a wrong first measurement does not stay', async () => {
		const renderer = await render(composer())
		windowY = 72
		await layOut(renderer, 72)
		expect(avoidingView(renderer).props.keyboardVerticalOffset).toBe(0)

		windowY = 162
		await fireKeyboard('keyboardWillShow', 328)
		expect(avoidingView(renderer).props.keyboardVerticalOffset).toBe(90)

		await act(() => renderer.unmount())
	})

	it('logs one line when the keyboard has opened on the displayed screen', async () => {
		const renderer = await render(
			<NavigationContext.Provider value={{ isFocused: () => true } as never}>
				{composer()}
			</NavigationContext.Provider>,
		)
		windowY = 162
		await layOut(renderer, 72, 700)
		contentBottomInWindow = 600
		await fireKeyboard('keyboardDidShow', 328)

		expect(mockLogDiagnosticEvent).toHaveBeenCalledTimes(1)
		const [level, message] = mockLogDiagnosticEvent.mock.calls[0] as [string, string]
		expect(level).toBe('info')
		expect(message).toContain('windowY=162')
		expect(message).toContain('layout.y=72')
		expect(message).toContain('layout.height=700')
		expect(message).toContain('keyboardHeight=328')
		expect(message).toContain('offset=90')
		expect(message).toMatch(/overlap=-?\d/)

		await act(() => renderer.unmount())
	})

	it('logs nothing when the keyboard opens while another tab is displayed', async () => {
		const renderer = await render(
			<NavigationContext.Provider value={{ isFocused: () => false } as never}>
				{composer()}
			</NavigationContext.Provider>,
		)
		windowY = 162
		await layOut(renderer, 72)
		await fireKeyboard('keyboardDidShow', 328)

		expect(mockLogDiagnosticEvent).not.toHaveBeenCalled()

		await act(() => renderer.unmount())
	})
})
