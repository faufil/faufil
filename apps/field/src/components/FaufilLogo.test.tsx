import { faufilLogo } from '@faufil/design-tokens'
import { Path, Svg } from 'react-native-svg'
import TestRenderer, { act } from 'react-test-renderer'

import { FaufilLogo, WORDMARK_SUBTITLE } from './FaufilLogo'

// Same context-free requirement as SplashScreen.test.tsx: the entry screens render this
// before every provider, so a render here must never throw for lack of one.
async function renderLogo(props: Parameters<typeof FaufilLogo>[0]) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<FaufilLogo {...props} />)
	})
	return renderer
}

const fillsOf = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findAllByType(Path).map((path) => path.props.fill)

describe('FaufilLogo', () => {
	it('draws the Faufil logo, named for screen readers', async () => {
		const renderer = await renderLogo({})
		expect(renderer.root.findAllByType(Path)).toHaveLength(faufilLogo.paths.length)
		expect(renderer.root.findByType(Svg).props.accessibilityLabel).toBe('Faufil')
	})

	it('uses the three greens by default, and the white version on the green banner', async () => {
		expect(fillsOf(await renderLogo({}))).toEqual([...faufilLogo.fills.light])
		expect(fillsOf(await renderLogo({ variant: 'onPrimary' }))).toEqual([
			...faufilLogo.fills.onDark,
		])
	})

	it('keeps the logo proportions at any height', async () => {
		const svg = (await renderLogo({ height: 80 })).root.findByType(Svg)
		const [, , w, h] = faufilLogo.viewBox
		expect(svg.props.height).toBe(80)
		expect(svg.props.width).toBeCloseTo((80 * w) / h)
	})

	// The entry screens all pair the logo with the same
	// "Terrain"-only subtitle, never "App Terrain" (internal codename only).
	it('centralizes the "Terrain" subtitle shared by every entry screen', () => {
		expect(WORDMARK_SUBTITLE).toBe('Terrain')
	})
})
