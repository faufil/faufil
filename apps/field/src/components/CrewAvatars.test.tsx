import { Image } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { CrewAvatars } from './CrewAvatars'
import { Text } from './Text'

jest.mock('../lib/auth-client', () => ({ getAuthToken: () => 'session-token' }))

const NAMES = ['Marion Peyre', 'Joël Grange', 'Rose Amblard', 'Olivier Tessier', 'Fanny Lacour']
const crewOf = (count: number) =>
	NAMES.slice(0, count).map((userName, index) => ({
		userId: `u-${index}`,
		userName,
		userImage: null,
	}))

function render(count: number) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(<CrewAvatars crew={crewOf(count)} size={22} />)
	})
	const texts = renderer.root.findAllByType(Text).map((node) => node.props.children)
	act(() => renderer.unmount())
	return texts
}

// Three photos at most, then « +N ».
describe('CrewAvatars', () => {
	it.each([
		[1, ['MP']],
		[2, ['MP', 'JG']],
		[3, ['MP', 'JG', 'RA']],
		[5, ['MP', 'JG', 'RA', '+2']],
	])('a crew of %i shows %j', (count, expected) => {
		expect(render(count)).toEqual(expected)
	})

	it('renders nothing for an empty crew', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(<CrewAvatars crew={[]} size={22} />)
		})
		expect(renderer.toJSON()).toBeNull()
		expect(renderer.root.findAllByType(Image)).toHaveLength(0)
		act(() => renderer.unmount())
	})

	it('is hidden from the screen reader, the names being written next to it', () => {
		let renderer!: TestRenderer.ReactTestRenderer
		act(() => {
			renderer = TestRenderer.create(<CrewAvatars crew={crewOf(2)} size={22} />)
		})
		const stack = renderer.root.findByProps({ testID: 'crew-avatars' })
		expect(stack.props.importantForAccessibility).toBe('no-hide-descendants')
		expect(stack.props.accessibilityElementsHidden).toBe(true)
		act(() => renderer.unmount())
	})
})
