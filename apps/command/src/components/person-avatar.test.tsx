import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { CrewAvatars, PersonAvatar } from './person-avatar'

// jsdom never loads an image. Radix's Avatar loads through `new window.Image()`: this stand-in
// fires `load` for any address, `error` for one containing "broken".
class FakeImage extends EventTarget {
	complete = false
	naturalWidth = 0
	referrerPolicy = ''
	crossOrigin: string | null = null
	set src(value: string) {
		queueMicrotask(() => {
			const ok = !value.includes('broken')
			this.complete = true
			this.naturalWidth = ok ? 1 : 0
			this.dispatchEvent(new Event(ok ? 'load' : 'error'))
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

const person = (n: number, image: string | null = null) => ({
	id: `user-${n}`,
	name: `Personne ${String.fromCharCode(64 + n)}`,
	image,
})

describe('PersonAvatar', () => {
	it('shows the photo once it has loaded', async () => {
		const { container } = render(<PersonAvatar name="Marion Peyre" image="/api/uploads/a.webp" />)
		await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
		expect(container.querySelector('img')?.getAttribute('src')).toBe('/api/uploads/a.webp')
	})

	it('shows the initials without a photo', () => {
		render(<PersonAvatar name="Marion Peyre" image={null} />)
		expect(screen.getByText('MP')).toBeTruthy()
	})

	it('shows the initials when the photo does not load', async () => {
		const { container } = render(
			<PersonAvatar name="Joël Grange" image="/api/uploads/broken.webp" />,
		)
		await waitFor(() => expect(screen.getByText('JG')).toBeTruthy())
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(container.querySelector('img')).toBeNull()
		expect(screen.getByText('JG')).toBeTruthy()
	})
})

describe('CrewAvatars', () => {
	const circles = (container: HTMLElement) =>
		container.querySelectorAll('[data-testid="crew-avatar"]').length
	const more = () => screen.queryByTestId('crew-avatars-more')?.textContent ?? null

	it('renders nothing for a Moyen without crew', () => {
		const { container } = render(<CrewAvatars crew={[]} />)
		expect(container.innerHTML).toBe('')
	})

	it.each([
		[1, 1, null],
		[2, 2, null],
		[3, 3, null],
		[5, 2, '+3'],
	])('a crew of %i shows %i photos and %s', (size, shown, extra) => {
		const crew = Array.from({ length: size }, (_, index) => person(index + 1))
		const { container } = render(<CrewAvatars crew={crew} />)
		expect(circles(container)).toBe(shown)
		expect(more()).toBe(extra)
	})

	it('names the whole crew in its tooltip and to a screen reader', () => {
		const crew = Array.from({ length: 5 }, (_, index) => person(index + 1))
		render(<CrewAvatars crew={crew} />)
		const stack = screen.getByRole('img')
		const names = crew.map((member) => member.name).join(', ')
		expect(stack.getAttribute('title')).toBe(names)
		expect(stack.getAttribute('aria-label')).toBe('workspace.equipes.crewNames')
	})
})
