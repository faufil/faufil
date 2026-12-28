import { CornerUpRight, MapPin } from 'lucide-react-native'
import { createElement } from 'react'
import TestRenderer, { act } from 'react-test-renderer'

import { NextManeuverBanner } from './NextManeuverBanner'
import { Text } from './Text'

function render(props: { maneuverType: number; maneuver: string; distanceLabel: string }) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(createElement(NextManeuverBanner, props))
	})
	return renderer
}

describe('NextManeuverBanner', () => {
	it('shows the distance and the (already-localized) maneuver text', () => {
		const renderer = render({
			maneuverType: 1,
			maneuver: 'Tournez à droite sur Rue B',
			distanceLabel: '150 m',
		})

		const texts = renderer.root.findAllByType(Text).map((node) => node.props.children)
		expect(texts).toContain('150 m')
		expect(texts).toContain('Tournez à droite sur Rue B')
	})

	it('picks a direction glyph matching the maneuver type', () => {
		const right = render({ maneuverType: 1, maneuver: 'x', distanceLabel: '10 m' })
		expect(right.root.findAllByType(CornerUpRight)).toHaveLength(1)

		const arrive = render({ maneuverType: 10, maneuver: 'x', distanceLabel: '0 m' })
		expect(arrive.root.findAllByType(MapPin)).toHaveLength(1)
	})
})
