import { createI18nInstance } from '@faufil/i18n'
import { screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The unread badge on the Messages tab: its states and its accessible name.
let activeSegment = 'equipes'
let railExpanded = false

vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: { experimental: false } }) }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ instanceAdmin: { amExperimental: { queryOptions: () => ({}) } } }),
}))
let unread = 0
vi.mock('./use-unread-messages', () => ({
	useUnreadMessagesCount: () => unread,
	useUnreadDocumentTitle: () => {},
}))
vi.mock('@/lib/use-rail-expanded', () => ({
	useRailExpanded: () => ({ railExpanded, toggleRailExpanded: vi.fn() }),
}))
vi.mock('@/components/ui/tooltip', () => ({
	Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
	TooltipTrigger: ({ children }: { children: React.ReactNode }) => <>{children}</>,
	TooltipContent: () => null,
}))

const { I18nextProvider } = await import('react-i18next')
const { renderWithRouter } = await import('@/test-router')
const { IconRail } = await import('./icon-rail')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	activeSegment = 'equipes'
	railExpanded = false
})

function renderRail(unreadMessages: number) {
	unread = unreadMessages
	return renderWithRouter(
		<I18nextProvider i18n={i18n}>
			<IconRail operationId="op-1" operationName="Op" />
		</I18nextProvider>,
		`/operations/op-1/${activeSegment}`,
	)
}

describe('IconRail unread badge', () => {
	it('shows nothing at zero and keeps the plain accessible name', async () => {
		await renderRail(0)
		expect(screen.queryByTestId('unread-badge')).toBeNull()
		expect(screen.getByRole('link', { name: 'Messages' })).toBeTruthy()
	})

	it('shows the count, named « Messages, 3 non lus »', async () => {
		await renderRail(3)
		expect(screen.getByTestId('unread-badge').textContent).toBe('3')
		expect(screen.getByRole('link', { name: 'Messages, 3 non lus' })).toBeTruthy()
	})

	it('singular name for one unread message', async () => {
		await renderRail(1)
		expect(screen.getByRole('link', { name: 'Messages, 1 non lu' })).toBeTruthy()
	})

	it('caps at 99+', async () => {
		await renderRail(100)
		expect(screen.getByTestId('unread-badge').textContent).toBe('99+')
	})

	it('inverts its colours while the Messages tab is open', async () => {
		activeSegment = 'messages'
		await renderRail(3)
		const cls = screen.getByTestId('unread-badge').className
		expect(cls).toContain('bg-primary-foreground')
		expect(cls).toContain('text-primary')
	})

	// The dark theme swaps --primary / --primary-foreground under `.dark`; using the
	// tokens (never a fixed green or white) is what keeps the badge readable there.
	it('takes the active-tab tokens otherwise, so the dark theme follows', async () => {
		await renderRail(3)
		const cls = screen.getByTestId('unread-badge').className.split(' ')
		expect(cls).toContain('bg-primary')
		expect(cls).toContain('text-primary-foreground')
		expect(cls.some((c) => /^(bg|text)-(green|white)/.test(c))).toBe(false)
	})

	it('keeps the same tokens inside a dark-themed parent', async () => {
		document.documentElement.classList.add('dark')
		try {
			activeSegment = 'messages'
			await renderRail(3)
			const cls = screen.getByTestId('unread-badge').className.split(' ')
			expect(cls).toContain('bg-primary-foreground')
			expect(cls.some((c) => /^(bg|text)-(green|white)/.test(c))).toBe(false)
		} finally {
			document.documentElement.classList.remove('dark')
		}
	})

	it('sits at the top right of the icon when the menu is collapsed, at the row end when expanded', async () => {
		await renderRail(3)
		expect(screen.getByTestId('unread-badge').className).toContain('absolute')
	})

	it('moves to the row end when the menu is expanded', async () => {
		railExpanded = true
		await renderRail(3)
		expect(screen.getByTestId('unread-badge').className).toContain('ml-auto')
	})

	it('reads « Messages » next to the badge when expanded, the count staying in the accessible name', async () => {
		railExpanded = true
		await renderRail(3)
		const link = screen.getByRole('link', { name: 'Messages, 3 non lus' })
		expect(link.textContent).toBe('Messages3')
	})
})

describe('IconRail Paramètres entry', () => {
	it.each(['parametres/vue-ensemble', 'parametres/zone'])(
		'is highlighted on %s',
		async (segment) => {
			activeSegment = segment
			await renderRail(0)
			expect(screen.getByRole('link', { name: 'Paramètres' }).getAttribute('aria-current')).toBe(
				'page',
			)
		},
	)

	it('is not highlighted elsewhere', async () => {
		await renderRail(0)
		expect(screen.getByRole('link', { name: 'Paramètres' }).hasAttribute('aria-current')).toBe(
			false,
		)
	})
})
