import { createI18nInstance } from '@faufil/i18n'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

function makeTrpcProxy(): unknown {
	return new Proxy(() => {}, {
		get: (_target, prop) => (prop === 'queryOptions' ? () => ({}) : makeTrpcProxy()),
	})
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: undefined, isError: false, refetch: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeTrpcProxy() }))
vi.mock('@/lib/auth-client', () => ({ authClient: { useSession: () => ({ data: null }) } }))
vi.mock('@/hooks/use-time-travel-playback', () => ({
	useTimeTravelPlayback: () => ({ isLive: true }),
}))

let mapMounts = 0
let mapInset: number | undefined
vi.mock('@/pages/operation-workspace/operation-map', async () => {
	const { useEffect } = await import('react')
	return {
		OperationMap: (props: { bottomInset?: number }) => {
			mapInset = props.bottomInset
			useEffect(() => {
				mapMounts++
			}, [])
			return <div data-testid="map" />
		},
	}
})
vi.mock('@/pages/operation-workspace/equipes-panel', () => ({
	EquipesPanel: () => <p>equipes-panel</p>,
}))
vi.mock('@/pages/operation-workspace/poi-panel', () => ({ PoiPanel: () => <p>poi-panel</p> }))
vi.mock('@/pages/operation-workspace/messages-panel', () => ({
	MessagesPanel: () => <p>desktop-messages</p>,
}))
vi.mock('@/pages/operation-workspace/journal-panel', () => ({
	JournalPanel: () => <p>desktop-journal</p>,
}))
let journalCanManage: boolean | undefined
vi.mock('@/pages/operation-workspace/phone/phone-journal-panel', () => ({
	PhoneJournalPanel: (props: { canManage: boolean }) => {
		journalCanManage = props.canManage
		return <p>phone-journal</p>
	},
}))
vi.mock('@/pages/operation-workspace/phone/phone-messages-panel', () => ({
	PhoneMessagesView: () => <p>phone-messages</p>,
}))
vi.mock('@/pages/operation-workspace/replay-controls', () => ({
	ReplayControls: (props: { layout: string }) => <p>replay-{props.layout}</p>,
}))
vi.mock('./public-layers-legend', () => ({ PublicLayersLegend: () => null }))

vi.mock('./public-operation-workspace-context', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./public-operation-workspace-context')>()
	return {
		...actual,
		useProvidePublicOperationWorkspace: (operationId: string) => ({
			...actual.useProvidePublicOperationWorkspace(operationId),
			operation: { id: 'op-1', name: 'Exercice Vercors', owningOrganizationId: 'org-1' } as never,
		}),
	}
})

// A controllable `(min-width: 768px)`, as in phone-layout.test.tsx.
let width = 390
const listeners = new Set<() => void>()
function setWidth(next: number) {
	width = next
	act(() => {
		for (const listener of listeners) listener()
	})
}
beforeEach(() => {
	mapMounts = 0
	width = 390
	vi.stubGlobal('matchMedia', (query: string) => ({
		get matches() {
			return query === '(min-width: 768px)' ? width >= 768 : true
		},
		media: query,
		addEventListener: (_: string, l: () => void) => listeners.add(l),
		removeEventListener: (_: string, l: () => void) => listeners.delete(l),
	}))
	vi.stubGlobal(
		'ResizeObserver',
		class {
			observe() {}
			disconnect() {}
		},
	)
})
afterEach(() => {
	vi.unstubAllGlobals()
	listeners.clear()
})

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) await new Promise((r) => i18n.on('initialized', r))
})

const { PublicOperationWorkspace } = await import('./public-operation-workspace')

function renderLink() {
	return render(
		<I18nextProvider i18n={i18n}>
			<PublicOperationWorkspace operationId="op-1" />
		</I18nextProvider>,
	)
}

// The public link below 768 px: the workspace's bottom bar and panel.
describe('public link on a phone', () => {
	it('has a bottom bar with the link’s own tabs, and the Operation’s name', () => {
		renderLink()
		const bar = screen.getByRole('navigation', { name: "Onglets de l'Opération" })
		expect(
			within(bar)
				.getAllByRole('button')
				.map((tab) => tab.textContent),
		).toEqual(['Pilotage', 'Points', 'Messages', 'Journal', 'Rejeu'])
		expect(screen.getByRole('heading', { name: 'Exercice Vercors' })).toBeTruthy()
		expect(within(bar).getByRole('button', { name: 'Pilotage' }).getAttribute('aria-current')).toBe(
			'page',
		)
	})

	it('puts Pilotage in the panel over the map, with its handle', () => {
		renderLink()
		expect(screen.getByText('equipes-panel')).toBeTruthy()
		expect(screen.getByRole('button', { name: /Agrandir le panneau/ })).toBeTruthy()
	})

	it('opens the phone Journal, read-only, and the phone Messages', async () => {
		const user = userEvent.setup()
		renderLink()
		await user.click(screen.getByRole('button', { name: 'Journal' }))
		expect(screen.getByText('phone-journal')).toBeTruthy()
		expect(journalCanManage).toBe(false)
		await user.click(screen.getByRole('button', { name: 'Messages' }))
		expect(screen.getByText('phone-messages')).toBeTruthy()
	})

	it('gives the Rejeu its phone controls', async () => {
		const user = userEvent.setup()
		renderLink()
		await user.click(screen.getByRole('button', { name: 'Rejeu' }))
		expect(screen.getByText('replay-phone')).toBeTruthy()
		expect(screen.queryByRole('button', { name: /Agrandir le panneau/ })).toBeNull()
	})

	it('also below 360 px, where the map used to be alone', () => {
		width = 320
		renderLink()
		expect(screen.getByRole('navigation', { name: "Onglets de l'Opération" })).toBeTruthy()
	})

	it('keeps the desktop rail from 768 px, and the same map across the threshold', () => {
		renderLink()
		setWidth(1024)
		expect(screen.queryByRole('navigation', { name: "Onglets de l'Opération" })).toBeNull()
		expect(screen.getByRole('button', { name: 'Pilotage' }).getAttribute('aria-pressed')).toBe(
			'true',
		)
		expect(mapInset).toBe(0)
		expect(mapMounts).toBe(1)
	})
})
