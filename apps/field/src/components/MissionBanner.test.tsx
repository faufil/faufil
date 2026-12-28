import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { MissionBanner } from './MissionBanner'

const baseProps = {
	icon: 'Flag' as const,
	eyebrow: 'Destination',
	title: 'Poste de secours',
	distanceLabel: '950 m',
	onPress: jest.fn(),
}

describe('MissionBanner', () => {
	// A destination assignment is exactly the kind of unprompted state change
	// this ticket's inventory covers.
	it('carries a polite live region on the surface that appears', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(<MissionBanner {...baseProps} />)
		})

		// Only one TouchableOpacity exists with no routeLabel/onPressRoute — the
		// container itself.
		expect(renderer.root.findByType(TouchableOpacity).props.accessibilityLiveRegion).toBe('polite')

		await act(() => {
			renderer.unmount()
		})
	})

	it('renders neither an ETA nor a route link when the caller omits them', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(<MissionBanner {...baseProps} />)
		})

		expect(renderer.root.findAllByProps({ children: '950 m' }).length).toBeGreaterThan(0)
		expect(() => renderer.root.findByProps({ children: 'Voir le trajet' })).toThrow()

		await act(() => {
			renderer.unmount()
		})
	})

	it('renders the ETA next to the distance when provided', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(<MissionBanner {...baseProps} etaLabel="~12 min" />)
		})

		expect(renderer.root.findByProps({ children: '~12 min' })).toBeTruthy()

		await act(() => {
			renderer.unmount()
		})
	})

	it('renders a tappable "Voir le trajet" link that fires its own handler, independent of onPress', async () => {
		const onPress = jest.fn()
		const onPressRoute = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				<MissionBanner
					{...baseProps}
					onPress={onPress}
					routeLabel="Voir le trajet"
					onPressRoute={onPressRoute}
				/>,
			)
		})

		// Both the outer banner TouchableOpacity and the inner route-link one
		// contain the "Voir le trajet" text as a descendant — the innermost
		// (most specific) match is the actual route-link touchable, last in
		// tree-traversal order.
		const matchingTouchables = renderer.root.findAllByType(TouchableOpacity).filter((instance) => {
			try {
				instance.findByProps({ children: 'Voir le trajet' })
				return true
			} catch {
				return false
			}
		})
		const routeTouchable = matchingTouchables.at(-1)
		expect(routeTouchable).toBeTruthy()

		await act(() => {
			routeTouchable?.props.onPress()
		})

		expect(onPressRoute).toHaveBeenCalledTimes(1)
		expect(onPress).not.toHaveBeenCalled()

		await act(() => {
			renderer.unmount()
		})
	})

	// A phone a version behind can receive a POI Type whose icon key
	// this build's @faufil/domain ICON_NAMES doesn't recognize yet
	// (ICON_COMPONENTS[icon] then resolves to undefined). Regression guard:
	// render must fall back to a default icon instead of crashing.
	it('falls back to a default icon for an unrecognized icon key, instead of crashing', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await expect(
			act(async () => {
				renderer = TestRenderer.create(
					// biome-ignore lint/suspicious/noExplicitAny: simulating a key this build's IconName union doesn't include
					<MissionBanner {...baseProps} icon={'SomeFutureIcon' as any} />,
				)
			}),
		).resolves.not.toThrow()
		expect(renderer.root.findByType(TouchableOpacity)).toBeTruthy()

		await act(() => {
			renderer.unmount()
		})
	})

	it('does not render the route link when only one of routeLabel/onPressRoute is given', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(<MissionBanner {...baseProps} routeLabel="Voir le trajet" />)
		})

		expect(() => renderer.root.findByProps({ children: 'Voir le trajet' })).toThrow()
		expect(renderer.root.findAllByType(Text).length).toBeGreaterThan(0)

		await act(() => {
			renderer.unmount()
		})
	})
})
