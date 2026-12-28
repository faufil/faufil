import { createElement } from 'react'
import { Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { useFirstReadPending } from './useFirstReadPending'

function Probe({ isPending }: { isPending: boolean }) {
	return createElement(Text, null, String(useFirstReadPending(isPending)))
}

function read(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root.findByType(Text).props.children as string
}

describe('useFirstReadPending', () => {
	it('reports pending while the first read is in flight', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { isPending: true }))
		})
		expect(read(renderer)).toBe('true')
	})

	it('stops reporting pending once the first read has answered, even when a refetch flips it back', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { isPending: true }))
		})
		act(() => renderer.update(createElement(Probe, { isPending: false })))
		act(() => renderer.update(createElement(Probe, { isPending: true })))
		expect(read(renderer)).toBe('false')
	})

	it('never reports pending when the first render already has an answer', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(createElement(Probe, { isPending: false }))
		})
		act(() => renderer.update(createElement(Probe, { isPending: true })))
		expect(read(renderer)).toBe('false')
	})
})
