import { createI18nInstance } from '@faufil/i18n'
import {
	Outlet,
	RouterProvider,
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// desktop/phone switch, real router: the tab, the map and a draft stay, one map.

let mapMounts = 0
const ws = {
	operationId: 'op-1',
	operation: { id: 'op-1', name: 'Veille', status: 'ACTIVE', owningOrganizationId: 'org-1' },
	operationNotFound: false,
	operationIsError: false,
	assets: [],
	members: [],
	canManageOps: true,
	isReadOnlyViewer: false,
	readOnly: false,
	organization: null,
	phoneSheet: { sheetHeight: 'medium', mapInset: 0, setSheetHeight: vi.fn(), setMapInset: vi.fn() },
	phoneSelection: { selecting: false, start: vi.fn(), finish: vi.fn() },
}

vi.mock('../workspace-context', () => ({
	useProvideOperationWorkspace: () => ws,
	useOperationWorkspace: () => ws,
	OperationWorkspaceProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))
vi.mock('@/hooks/use-workspace-dialogs', () => ({ useWorkspaceDialogs: () => ({}) }))
vi.mock('@/hooks/use-time-travel-playback', () => ({ useTimeTravelPlayback: () => ({}) }))
vi.mock('../workspace-dialogs', () => ({ WorkspaceDialogs: () => null }))
vi.mock('./phone-alerts-banner', () => ({ WorkspaceAlertsBanner: () => null }))
vi.mock('../operation-end-banner', () => ({ OperationEndBanner: () => null }))
vi.mock('../no-perimeter-prompt', () => ({ NoPerimeterPrompt: () => null }))
vi.mock('../icon-rail', () => ({ IconRail: () => <nav aria-label="rail" /> }))
vi.mock('./phone-operation-header', () => ({
	OperationShellHeader: ({ compact }: { compact: boolean }) => (
		<header>{compact ? 'phone-header' : 'desktop-header'}</header>
	),
}))
vi.mock('../use-unread-messages', () => ({ useUnreadMessagesCount: () => 2 }))
vi.mock('@/lib/document-title', () => ({ useTitleContext: () => {} }))
vi.mock('../operation-map', () => ({
	OperationMap: () => {
		useEffect(() => {
			mapMounts++
		}, [])
		return <div data-testid="map" />
	},
}))

// A controllable `(min-width: 768px)`.
let width = 1024
const listeners = new Set<() => void>()
function setWidth(next: number) {
	width = next
	act(() => {
		for (const listener of listeners) listener()
	})
}
beforeEach(() => {
	mapMounts = 0
	width = 1024
	vi.stubGlobal('matchMedia', (query: string) => ({
		get matches() {
			return query === '(min-width: 768px)' ? width >= 768 : true
		},
		media: query,
		addEventListener: (_: string, l: () => void) => listeners.add(l),
		removeEventListener: (_: string, l: () => void) => listeners.delete(l),
	}))
})
afterEach(() => {
	vi.unstubAllGlobals()
	listeners.clear()
})

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})

const { OperationDetailPage, OperationMapLayout } = await import('../../operation-detail-page')

function Draft({ label }: { label: string }) {
	return <textarea aria-label={label} />
}

function renderWorkspace(path: string) {
	const root = createRootRoute({ component: Outlet })
	const detail = createRoute({
		getParentRoute: () => root,
		path: '/operations/$operationId',
		component: OperationDetailPage,
	})
	const layout = createRoute({
		getParentRoute: () => detail,
		id: 'map-layout',
		component: OperationMapLayout,
	})
	const tab = (p: string) =>
		createRoute({ getParentRoute: () => layout, path: p, component: () => <Draft label={p} /> })
	const tree = root.addChildren([
		detail.addChildren([
			layout.addChildren(['equipes', 'poi', 'messages', 'journal', 'plus'].map(tab)),
		]),
	])
	const router = createRouter({
		routeTree: tree,
		history: createMemoryHistory({ initialEntries: [path] }),
	})
	render(
		<I18nextProvider i18n={i18n}>
			<RouterProvider router={router} />
		</I18nextProvider>,
	)
	return router
}

describe('phone layout', () => {
	it('keeps the tab, the map and a draft from 800 to 600 px and back', async () => {
		const router = renderWorkspace('/operations/op-1/messages?lat=44.7&lon=5.4&zoom=12')
		const draft = (await screen.findByLabelText('messages')) as HTMLTextAreaElement
		fireEvent.change(draft, { target: { value: 'On arrive' } })
		expect(screen.getByText('desktop-header')).toBeTruthy()

		setWidth(800)
		setWidth(600)
		expect(screen.getByText('phone-header')).toBeTruthy()
		expect(screen.queryByRole('navigation', { name: 'rail' })).toBeNull()
		expect((screen.getByLabelText('messages') as HTMLTextAreaElement).value).toBe('On arrive')

		setWidth(800)
		expect(screen.getByText('desktop-header')).toBeTruthy()
		expect(screen.getByLabelText('messages')).toBe(draft)
		expect(draft.value).toBe('On arrive')
		expect(router.state.location.pathname).toBe('/operations/op-1/messages')
		expect(router.state.location.search).toMatchObject({ lat: 44.7, lon: 5.4, zoom: 12 })
		expect(mapMounts).toBe(1)
	})

	it('mounts one map whatever the tab', async () => {
		width = 600
		const router = renderWorkspace('/operations/op-1/equipes')
		await screen.findByLabelText('equipes')
		for (const tab of ['poi', 'messages', 'journal', 'plus', 'equipes']) {
			await act(() => router.navigate({ to: `/operations/op-1/${tab}` }))
			expect(screen.getAllByTestId('map')).toHaveLength(1)
		}
		expect(mapMounts).toBe(1)
	})

	it('shows five named links in the bottom bar, the active one announced', async () => {
		width = 600
		renderWorkspace('/operations/op-1/journal')
		const bar = await screen.findByRole('navigation', { name: "Onglets de l'Opération" })
		const links = Array.from(bar.querySelectorAll('a'))
		expect(links.map((a) => a.textContent)).toEqual([
			'Pilotage',
			'Points',
			'2Messages',
			'Journal',
			'Plus',
		])
		expect(screen.getByRole('link', { name: 'Messages, 2 non lus' })).toBeTruthy()
		const current = links.filter((a) => a.getAttribute('aria-current') === 'page')
		expect(current.map((a) => a.textContent)).toEqual(['Journal'])
		// 44 px at least: `min-h-14` is 56 px, `min-w-11` 44 px.
		for (const link of links) expect(link.className).toMatch(/min-h-14.*min-w-11/)
	})

	it('has no bottom bar from 768 px up', async () => {
		renderWorkspace('/operations/op-1/equipes')
		await screen.findByLabelText('equipes')
		expect(screen.queryByRole('navigation', { name: "Onglets de l'Opération" })).toBeNull()
		expect(screen.getByRole('navigation', { name: 'rail' })).toBeTruthy()
	})
})
