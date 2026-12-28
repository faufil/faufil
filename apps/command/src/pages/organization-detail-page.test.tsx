import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ComponentType, ReactNode } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// Every page of an Organization, opened by a Membre: values to read, no write
// control left active. `organization.update`, the catalogs, trackers, layers and
// invitations are Admin-or-Éditeur on the server, so an active button would only
// end on "Vous n'avez pas les droits pour cette action."
const organizationId = '00000000-0000-4000-8000-000000000001'
const stamp = '2026-12-23T08:00:00.000Z'
let myRole = 'MEMBER'
const organization = {
	id: organizationId,
	name: 'Secours du Val',
	tag: 'SDV',
	logoUrl: 'https://example.test/l.png',
	get myRole() {
		return myRole
	},
	tier: 'PAID',
	retentionWindowDays: 30,
	appLockDelaySeconds: null,
	createdAt: stamp,
	updatedAt: stamp,
}
const template = (id: string, name: string) => ({
	id,
	organizationId,
	name,
	icon: 'circle',
	color: '#2563eb',
	position: 0,
	createdAt: stamp,
	updatedAt: stamp,
})
// One row per list, so the per-row actions render too.
const data: Record<string, unknown> = {
	'organization.get': organization,
	'operation.list': [
		{
			id: 'op-1',
			name: 'Crue de la Loire',
			status: 'ACTIVE',
			type: 'REAL',
			owningOrganizationId: organizationId,
			createdAt: stamp,
			updatedAt: stamp,
			activatedAt: stamp,
			closedAt: null,
			plannedEndAt: null,
			assetCount: 3,
			memberCount: 4,
		},
	],
	'operationMember.listMine': [],
	'organizationMember.list': [
		{
			userId: 'u1',
			userName: 'Ada',
			userEmail: 'ada@example.test',
			role: 'ADMIN',
			isAgent: false,
			operations: [],
		},
	],
	'organizationInvitation.list': [
		{ id: 'inv-1', email: 'bob@example.test', role: 'MEMBER', expiresAt: stamp, createdAt: stamp },
	],
	'assetTypeTemplate.list': [template('at-1', 'VSAV')],
	'poiTypeTemplate.list': [template('pt-1', 'Point de rassemblement')],
	'zoneTypeTemplate.list': [template('zt-1', 'Zone de recherche')],
	'assetStatusTemplate.list': [
		{ ...template('st-1', 'Disponible'), label: null, code: 'available' },
	],
	'organizationTracker.list': [
		{
			id: 'tr-1',
			organizationId,
			name: 'Balise 1',
			imei: '123456789012345',
			status: 'active',
			createdAt: stamp,
		},
	],
	'mapLayerTemplate.list': [
		{
			...template('ml-1', 'Cadastre'),
			kind: 'XYZ',
			urlTemplate: 'https://tiles.example.test/{z}/{x}/{y}.png',
			attribution: '',
			opacity: 1,
			isDefaultVisible: false,
		},
	],
	'organization.consumption': null,
	'instanceAdmin.amExperimental': false,
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { queryKey: [string] }) => ({
		data: data[options.queryKey[0]],
		isLoading: false,
		isPending: false,
		isError: false,
	}),
	useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, error: null }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

// Any procedure path: `trpc.a.b.queryOptions()` keys the query by "a.b".
vi.mock('@/lib/trpc', () => {
	const procedure = (path: string[]): unknown =>
		new Proxy(() => {}, {
			get: (_, key: string) => {
				const name = path.join('.')
				if (key === 'queryOptions') return () => ({ queryKey: [name] })
				if (key === 'queryKey') return () => [name]
				if (key === 'mutationOptions') return () => ({})
				return procedure([...path, key])
			},
		})
	return { useTRPC: () => procedure([]) }
})

vi.mock('@tanstack/react-router', () => ({
	getRouteApi: () => ({ useParams: () => ({ organizationId }) }),
	useNavigate: () => vi.fn(),
	Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
	Outlet: () => null,
}))
vi.mock('@/lib/auth-client', () => ({
	authClient: { useSession: () => ({ data: { user: { id: 'u-member' } } }) },
}))

const { I18nextProvider } = await import('react-i18next')
const tabs = await import('./organization-detail-page')
const { OrganizationConsumptionTab } = await import('./organization-consumption-tab')
const { OrganizationIdentityTab } = await import('./organization-identity-tab')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const pages: [string, ComponentType][] = [
	['operations', tabs.OrganizationOperationsTab],
	['people', tabs.OrganizationMembersTab],
	['asset types', tabs.OrganizationAssetTypesTab],
	['POI types', tabs.OrganizationPoiTypesTab],
	['zone types', tabs.OrganizationZoneTypesTab],
	['statuses', tabs.OrganizationAssetStatusesTab],
	['trackers', tabs.OrganizationTrackersTab],
	['layers', tabs.OrganizationLayersTab],
	['identity', OrganizationIdentityTab],
	['consumption', OrganizationConsumptionTab],
	['settings', tabs.OrganizationSettingsTab],
]

// A "?" HelpHint or an "i" tooltip only reads out help: it writes nothing.
const isHelp = (el: Element) => el.querySelector('.lucide-circle-help, .lucide-info') !== null

function activeControls(Page: ComponentType): string[] {
	render(
		<I18nextProvider i18n={i18n}>
			<Page />
		</I18nextProvider>,
	)
	return [
		...screen.queryAllByRole('button'),
		...screen.queryAllByRole('textbox'),
		...screen.queryAllByRole('spinbutton'),
		...screen.queryAllByRole('combobox'),
		...screen.queryAllByRole('checkbox'),
		...screen.queryAllByRole('switch'),
	]
		.filter((el) => !(el as HTMLButtonElement).disabled && !isHelp(el))
		.map((el) => el.getAttribute('aria-label') || el.textContent?.trim() || el.tagName)
}

describe('Organization pages opened by a Membre', () => {
	beforeAll(() => {
		myRole = 'MEMBER'
	})

	it.each(pages)('%s: no active write control', (_, Page) => {
		expect(activeControls(Page)).toEqual([])
	})
})

// The same pages as an Admin, so the walk above is not passing on empty pages.
describe('Organization pages opened by an Admin', () => {
	beforeAll(() => {
		myRole = 'ADMIN'
	})

	it.each(pages.filter(([name]) => name !== 'consumption'))('%s: write controls', (_, Page) => {
		expect(activeControls(Page).length).toBeGreaterThan(0)
	})
})
