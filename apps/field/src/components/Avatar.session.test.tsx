import { createElement } from 'react'
import { Image, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import {
	PRODUCTION_PROFILE,
	type ServerProfileContextValue,
	ServerProfileProvider,
} from '../lib/server-profile'
import { Avatar } from './Avatar'

let mockToken: string | null = 'session-token'
jest.mock('../lib/auth-client', () => ({ getAuthToken: () => mockToken }))

const PHOTO = 'https://api.faufil.app/api/uploads/files/0f8c7a52-3b1e-4c1d-9a6f-2d4e5b6c7d8e.webp'
const SERVER = { profile: PRODUCTION_PROFILE } as ServerProfileContextValue

function render(imageUrl: string, server: ServerProfileContextValue | null = SERVER) {
	const avatar = createElement(Avatar, { name: 'Jamie Field', imageUrl })
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(
			server ? createElement(ServerProfileProvider, { value: server }, avatar) : avatar,
		)
	})
	return renderer
}

beforeEach(() => {
	mockToken = 'session-token'
})

// The photo route asks for a session: the token goes with the image request,
// and only to the server this session talks to.
describe('Avatar, photo loaded with the session', () => {
	it('sends the session token to the chosen server', () => {
		const renderer = render(PHOTO)
		expect(renderer.root.findByType(Image).props.source).toEqual({
			uri: PHOTO,
			headers: { Origin: 'https://faufil.app', Authorization: 'Bearer session-token' },
		})
		act(() => renderer.unmount())
	})

	it('gives initials, and sends nothing, for an address on another server', () => {
		const renderer = render('https://exemple.org/a.jpg')
		expect(renderer.root.findAllByType(Image)).toHaveLength(0)
		expect(renderer.root.findAllByType(Text).map((node) => node.props.children)).toContain('JF')
		act(() => renderer.unmount())
	})

	it('gives initials without a session token', () => {
		mockToken = null
		const renderer = render(PHOTO)
		expect(renderer.root.findAllByType(Image)).toHaveLength(0)
		act(() => renderer.unmount())
	})

	it('gives initials outside a server profile', () => {
		const renderer = render(PHOTO, null)
		expect(renderer.root.findAllByType(Image)).toHaveLength(0)
		act(() => renderer.unmount())
	})
})
