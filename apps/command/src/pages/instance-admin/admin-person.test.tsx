import { createI18nInstance } from '@faufil/i18n'
import { render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The photo of a person in the Instance administration.

vi.mock('@tanstack/react-router', () => ({
	Link: ({ children, title, params }: { children: ReactNode; title?: string; params?: object }) => (
		<a href={`/fiche/${Object.values(params ?? {}).join('/')}`} title={title}>
			{children}
		</a>
	),
}))

const { AdminPerson, AdminPersonAvatar, JournalAuthor, MemberPerson } = await import(
	'./admin-person'
)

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

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
const renderFr = (node: ReactNode) => render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>)

describe('AdminPersonAvatar', () => {
	it('shows the photo, hidden from screen readers', async () => {
		const { container } = renderFr(<AdminPersonAvatar name="Lina Martin" image="/a.webp" />)
		await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
		expect(container.firstElementChild?.getAttribute('aria-hidden')).toBe('true')
	})

	it('keeps the initials when the photo does not load', async () => {
		renderFr(<AdminPersonAvatar name="Lina Martin" image="/broken.webp" />)
		expect(await screen.findByText('LM')).toBeTruthy()
	})

	it('gives an Agent its robot', () => {
		renderFr(<AdminPersonAvatar name="Agent météo" image={null} isAgent />)
		expect(screen.getByTestId('agent-avatar')).toBeTruthy()
		expect(screen.queryByTestId('person-avatar')).toBeNull()
	})
})

describe('AdminPerson', () => {
	it('reads the name once', () => {
		renderFr(
			<span data-testid="cell">
				<AdminPerson name="Lina Martin" image={null} detail="lina@exemple.org" />
			</span>,
		)
		const cell = screen.getByTestId('cell')
		const readable = [...cell.querySelectorAll('span')]
			.filter((node) => !node.closest('[aria-hidden="true"]'))
			.filter((node) => node.children.length === 0)
			.map((node) => node.textContent)
		expect(readable).toEqual(['Lina Martin', 'lina@exemple.org'])
	})
})

describe('MemberPerson', () => {
	it('falls back to the address without a name, and gives an Agent its robot', () => {
		const member = { userId: 'u1', name: null, email: 'lina@exemple.org', userImage: null }
		renderFr(<MemberPerson member={{ ...member, isAgent: true }} />)
		expect(screen.getByText('lina@exemple.org')).toBeTruthy()
		expect(screen.getByTestId('agent-avatar')).toBeTruthy()
	})
})

describe('JournalAuthor', () => {
	it('says « Anonymisé » without an avatar once the author is gone', () => {
		renderFr(
			<JournalAuthor entry={{ authorName: null, authorImage: null, authorIsAgent: false }} />,
		)
		expect(screen.getByText(i18n.t('instanceAdmin.journal.anonymized'))).toBeTruthy()
		expect(screen.queryByTestId('person-avatar')).toBeNull()
	})
})
