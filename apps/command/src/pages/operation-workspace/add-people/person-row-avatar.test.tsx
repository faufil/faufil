import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { PersonRowAvatar } from './person-row-avatar'

// jsdom never loads an image: this stand-in fires `load` for any address.
class FakeImage extends EventTarget {
	complete = false
	naturalWidth = 0
	referrerPolicy = ''
	crossOrigin: string | null = null
	set src(_value: string) {
		queueMicrotask(() => {
			this.complete = true
			this.naturalWidth = 1
			this.dispatchEvent(new Event('load'))
		})
	}
}
const RealImage = window.Image
beforeEach(() => {
	window.Image = FakeImage as unknown as typeof window.Image
})
afterEach(() => {
	window.Image = RealImage
})

describe('PersonRowAvatar', () => {
	it('shows the photo of a person with an account', async () => {
		const { container } = render(
			<PersonRowAvatar row={{ avatar: 'initials', title: 'Lina Martin', image: '/a.webp' }} />,
		)
		await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
	})

	it('keeps the envelope for an address without an account', () => {
		const { container } = render(
			<PersonRowAvatar row={{ avatar: 'mail', title: 'lina@exemple.org' }} />,
		)
		expect(screen.queryByTestId('person-avatar')).toBeNull()
		expect(container.querySelector('svg')).not.toBeNull()
	})

	it('gives an Agent its robot', () => {
		render(<PersonRowAvatar row={{ avatar: 'agent', title: 'Agent météo' }} />)
		expect(screen.getByTestId('agent-avatar')).toBeTruthy()
	})
})
