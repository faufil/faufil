import { TouchableOpacity, View } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { AssetRow } from './AssetRow'
import { Text } from './Text'

const base = {
	name: '4x4 Die',
	icon: 'Car' as const,
	statusColor: '#1d4ed8',
	statusLabel: 'En route',
	crewLine: 'Olivier Tessier, Fanny Lacour',
	noPositionLabel: 'Sans position',
	showOnMapHint: 'Voir sur la carte',
	onShowOnMap: jest.fn(),
}

function flattenText(node: TestRenderer.ReactTestInstance | string): string {
	if (typeof node === 'string') return node
	return node.children.map(flattenText).join('')
}

async function render(
	props: Partial<Omit<typeof base, 'onShowOnMap'>> & { onShowOnMap?: (() => void) | null },
) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<AssetRow {...base} {...props} />)
	})
	return renderer
}

// A « Sur le terrain » row (maquette 02).
describe('AssetRow', () => {
	it('writes the name, then « Statut · équipage »', async () => {
		const renderer = await render({})
		const texts = renderer.root.findAllByType(Text).map(flattenText)
		expect(texts).toContain('4x4 Die')
		expect(texts).toContain('En route · Olivier Tessier, Fanny Lacour')
		await act(() => renderer.unmount())
	})

	it('writes the status alone when the crew line is empty', async () => {
		const renderer = await render({ crewLine: '' })
		const texts = renderer.root.findAllByType(Text).map(flattenText)
		expect(texts).toContain('En route')
		expect(texts.some((text) => text.includes(' · '))).toBe(false)
		await act(() => renderer.unmount())
	})

	it('is one button that shows the Moyen on the Map, read once with its gesture', async () => {
		const onShowOnMap = jest.fn()
		const renderer = await render({ onShowOnMap })
		const buttons = renderer.root.findAllByType(TouchableOpacity)
		expect(buttons).toHaveLength(1)
		expect(buttons[0].props.accessibilityLabel).toBe(
			'4x4 Die, En route, Olivier Tessier, Fanny Lacour',
		)
		expect(buttons[0].props.accessibilityHint).toBe('Voir sur la carte')
		await act(() => buttons[0].props.onPress())
		expect(onShowOnMap).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})

	it('reads « Sans position » and is no button without a position', async () => {
		const renderer = await render({ onShowOnMap: null })
		expect(renderer.root.findAllByType(TouchableOpacity)).toHaveLength(0)
		expect(renderer.root.findAllByType(Text).map(flattenText)).toContain('Sans position')
		const row = renderer.root.findAllByType(View).find((node) => node.props.accessible)
		expect(row?.props.accessibilityLabel).toBe(
			'4x4 Die, En route, Olivier Tessier, Fanny Lacour, Sans position',
		)
		await act(() => renderer.unmount())
	})
})
