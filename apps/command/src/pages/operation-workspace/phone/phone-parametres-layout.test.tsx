import { createI18nInstance } from '@faufil/i18n'
import {
	Outlet,
	RouterProvider,
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// Paramètres on a phone: the list first, each section full screen with a way
// back, and a change of width that keeps the section and what was typed in it.

const ws = {
	operationId: 'op-1',
	operation: { id: 'op-1', status: 'ACTIVE', type: 'REAL', owningOrganizationId: 'org-1' },
	members: [],
	assets: [],
	assetTypes: [],
	poiTypes: [],
	zoneTypes: [],
	canManageOps: true,
	readOnly: false,
}

vi.mock('../workspace-context', () => ({ useOperationWorkspace: () => ws }))
vi.mock('../parametres-nav', () => ({ ParametresNav: () => <nav aria-label="sous-menu" /> }))
vi.mock('../parametres-lock-banner', () => ({ ParametresLockBanner: () => null }))
vi.mock('../parametres-types-banner', () => ({
	TypesSubtitle: () => <span>subtitle</span>,
	FromTemplatesButton: () => <button type="button">from-templates</button>,
}))
// A header action that holds what is typed in it, like the « Créer un type » dialog.
vi.mock('../parametres-types-sections', async () => {
	const { useState } = await import('react')
	return {
		TypesCreateButton: () => {
			const [name, setName] = useState('')
			return <input aria-label="type-name" value={name} onChange={(e) => setName(e.target.value)} />
		},
	}
})
vi.mock('../participants-add-people', () => ({ ParticipantsAddPeople: () => null }))
vi.mock('@/lib/document-title', () => ({ usePageLabel: () => {} }))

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

const { ParametresLayout } = await import('../parametres-layout')

function renderParametres(path: string) {
	const root = createRootRoute({ component: Outlet })
	const parametres = createRoute({
		getParentRoute: () => root,
		path: '/operations/$operationId/parametres',
		component: ParametresLayout,
	})
	const section = (p: string) =>
		createRoute({
			getParentRoute: () => parametres,
			path: p,
			component: () => <textarea aria-label={p} />,
		})
	const plus = createRoute({ getParentRoute: () => root, path: '/operations/$operationId/plus' })
	const tree = root.addChildren([
		parametres.addChildren(['vue-ensemble', 'general', 'types-poi'].map(section)),
		plus,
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

const back = () =>
	screen.queryAllByRole('link').find((link) => link.querySelector('svg') && !link.textContent)

describe('Paramètres on a phone', () => {
	it('keeps the section and a draft from 1 024 to 600 px and back', async () => {
		renderParametres('/operations/op-1/parametres/general')
		const draft = (await screen.findByLabelText('general')) as HTMLTextAreaElement
		fireEvent.change(draft, { target: { value: 'Veille du col' } })
		expect(screen.getByRole('navigation', { name: 'sous-menu' })).toBeTruthy()
		expect(back()).toBeUndefined()

		setWidth(600)
		expect(screen.queryByRole('navigation', { name: 'sous-menu' })).toBeNull()
		expect(back()).toBeTruthy()
		expect(screen.getAllByRole('heading', { level: 1, name: 'Général' })).toHaveLength(1)
		expect(screen.getByLabelText('general')).toBe(draft)

		setWidth(1024)
		expect(back()).toBeUndefined()
		expect(screen.getByLabelText('general')).toBe(draft)
		expect(draft.value).toBe('Veille du col')
	})

	it('keeps what is typed in a header action across 768 px, both ways', async () => {
		renderParametres('/operations/op-1/parametres/types-poi')
		await screen.findByLabelText('types-poi')
		fireEvent.change(screen.getByLabelText('type-name'), { target: { value: 'Abri' } })

		setWidth(600)
		const field = screen.getByLabelText('type-name') as HTMLInputElement
		expect(field.value).toBe('Abri')
		fireEvent.change(field, { target: { value: 'Abri bus' } })

		setWidth(1024)
		expect((screen.getByLabelText('type-name') as HTMLInputElement).value).toBe('Abri bus')
	})

	it('goes back from a section to the list, and from the list to « Plus »', async () => {
		width = 600
		const router = renderParametres('/operations/op-1/parametres/general')
		await screen.findByLabelText('general')
		expect(back()?.getAttribute('aria-label')).toBe('Paramètres')
		await act(async () => back()?.click())
		expect(router.state.location.pathname).toBe('/operations/op-1/parametres/vue-ensemble')

		expect(back()?.getAttribute('aria-label')).toBe('Plus')
		expect(screen.getByRole('link', { name: 'Inviter' })).toBeTruthy()
		await act(async () => back()?.click())
		expect(router.state.location.pathname).toBe('/operations/op-1/plus')
	})

	it('switches between the three Type catalogs, the current one announced', async () => {
		width = 600
		renderParametres('/operations/op-1/parametres/types-poi')
		await screen.findByLabelText('types-poi')
		const types = screen.getByRole('navigation', { name: 'Types' })
		const links = within(types).getAllByRole('link')
		expect(links.map((link) => link.textContent)).toEqual(['Moyens', 'POI', 'Zones'])
		expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([null, 'page', null])
	})
})
