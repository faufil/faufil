import { createElement } from 'react'
import { Image, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { PRODUCTION_PROFILE, ServerProfileProvider } from '../lib/server-profile'
import { Avatar } from './Avatar'

// A photo only loads from our upload route, with the session token.
jest.mock('../lib/auth-client', () => ({ getAuthToken: () => 'session-token' }))
const FILES = 'https://api.faufil.app/api/uploads/files'
const PHOTO = `${FILES}/0f8c7a52-3b1e-4c1d-9a6f-2d4e5b6c7d8e.webp`
const SERVER = { profile: PRODUCTION_PROFILE } as Parameters<
	typeof ServerProfileProvider
>[0]['value']

const tree = (imageUrl: string | null) =>
	createElement(
		ServerProfileProvider,
		{ value: SERVER },
		createElement(Avatar, { name: 'Jamie Field', imageUrl }),
	)

function render(imageUrl: string | null) {
	let renderer!: TestRenderer.ReactTestRenderer
	act(() => {
		renderer = TestRenderer.create(tree(imageUrl))
	})
	return renderer
}

const texts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findAllByType(Text).map((node) => node.props.children)

describe('Avatar', () => {
	it('renders the image, and no initials, when imageUrl is set', () => {
		const renderer = render(PHOTO)
		expect(renderer.root.findByType(Image).props.source.uri).toBe(PHOTO)
		expect(renderer.root.findAllByType(Text)).toHaveLength(0)
		act(() => renderer.unmount())
	})

	it('renders initials when imageUrl is null', () => {
		const renderer = render(null)
		expect(renderer.root.findAllByType(Image)).toHaveLength(0)
		expect(texts(renderer)).toContain('JF')
		act(() => renderer.unmount())
	})

	it('falls back to initials (not a broken image) when the image fails to load', () => {
		const renderer = render(PHOTO)
		act(() => renderer.root.findByType(Image).props.onError())
		expect(renderer.root.findAllByType(Image)).toHaveLength(0)
		expect(texts(renderer)).toContain('JF')
		act(() => renderer.unmount())
	})

	it('retries the image when a fresh URL arrives after a previous failure', () => {
		const renderer = render(PHOTO)
		act(() => renderer.root.findByType(Image).props.onError())
		const fresh = `${FILES}/1a2b3c4d-0000-4000-8000-000000000000.webp`
		act(() => renderer.update(tree(fresh)))
		expect(renderer.root.findByType(Image).props.source.uri).toBe(fresh)
		act(() => renderer.unmount())
	})
})
