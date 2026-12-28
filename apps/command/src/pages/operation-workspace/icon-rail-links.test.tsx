import { createI18nInstance } from '@faufil/i18n'
import { screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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

function renderRail(unreadMessages: number, search = '') {
	unread = unreadMessages
	return renderWithRouter(
		<I18nextProvider i18n={i18n}>
			<IconRail operationId="op-1" operationName="Op" />
		</I18nextProvider>,
		`/operations/op-1/${activeSegment}${search}`,
	)
}

// Each tab is a real link: Cmd + clic opens it in a new browser tab, with the camera.
describe('IconRail links', () => {
	it.each([
		['Pilotage', 'equipes'],
		["Points d'intérêt", 'poi'],
		['Routage', 'routing'],
		['Calques', 'calques'],
		['Messages', 'messages'],
		['Fichiers', 'files'],
		['Journal', 'journal'],
		['Paramètres', 'parametres'],
	])('« %s » points at /operations/op-1/%s, keeping the camera', async (name, segment) => {
		await renderRail(0, '?lat=45.1&lon=5.7&zoom=12')
		expect(screen.getByRole('link', { name }).getAttribute('href')).toBe(
			`/operations/op-1/${segment}?lat=45.1&lon=5.7&zoom=12`,
		)
	})

	it('marks the open tab as the current page', async () => {
		activeSegment = 'poi'
		await renderRail(0)
		expect(
			screen.getByRole('link', { name: "Points d'intérêt" }).getAttribute('aria-current'),
		).toBe('page')
		expect(screen.getByRole('link', { name: 'Pilotage' }).hasAttribute('aria-current')).toBe(false)
	})

	it('keeps « Développer » a toggle button', async () => {
		await renderRail(0)
		const toggle = screen.getByRole('button', { name: 'Développer la barre latérale' })
		expect(toggle.getAttribute('aria-pressed')).toBe('false')
		expect(screen.queryAllByRole('button')).toHaveLength(1)
	})
})
