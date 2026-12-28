import { faufilLogo } from '@faufil/design-tokens'
import { Path } from 'react-native-svg'
import TestRenderer, { act } from 'react-test-renderer'

import { FaufilLogo } from './FaufilLogo'

// In the validated SVG only the four ball-of-yarn paths are evenodd; the word
// "faufil" is nonzero, otherwise its self-crossing strokes render with holes.
it('fills each path with its own rule: evenodd for the ball of yarn, nonzero for the word', async () => {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(<FaufilLogo />)
	})
	const rules = renderer.root.findAllByType(Path).map((path) => path.props.fillRule)
	expect(rules).toEqual(faufilLogo.paths.map((path) => path.fillRule))
	expect(rules).toEqual(['evenodd', 'evenodd', 'evenodd', 'evenodd', 'nonzero'])
})
