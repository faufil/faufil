import { Image, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { OrgAvatar } from './OrgAvatar'

describe('OrgAvatar', () => {
	it('renders the Organization tag as initials when there is no logo', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(<OrgAvatar name="Valley Rescue" tag="VR" logoUrl={null} />)
		})

		expect(renderer.root.findByType(Text).props.children).toBe('VR')
		expect(renderer.root.findAllByType(Image)).toHaveLength(0)

		await act(() => {
			renderer.unmount()
		})
	})

	it('renders the logo image instead of initials when logoUrl is set', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				<OrgAvatar name="Valley Rescue" tag="VR" logoUrl="https://example.test/logo.png" />,
			)
		})

		expect(renderer.root.findAllByType(Text)).toHaveLength(0)
		expect(renderer.root.findByType(Image).props.source).toEqual({
			uri: 'https://example.test/logo.png',
		})

		await act(() => {
			renderer.unmount()
		})
	})

	// A long tag used to render in full and get cut off by
	// `numberOfLines={1}` into an ellipsis ("NA…") instead of readable initials.
	it('reduces a long tag to initials instead of truncating it', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(<OrgAvatar name="Faufil" tag="NAVIS" logoUrl={null} />)
		})

		expect(renderer.root.findByType(Text).props.children).toBe('NA')

		await act(() => {
			renderer.unmount()
		})
	})

	it('renders an empty square, not a placeholder character, for an empty tag', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(<OrgAvatar name="Sans tag" tag="" logoUrl={null} />)
		})

		expect(renderer.root.findByType(Text).props.children).toBe('')

		await act(() => {
			renderer.unmount()
		})
	})
})
