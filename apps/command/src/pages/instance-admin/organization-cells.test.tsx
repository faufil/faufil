import { createI18nInstance } from '@faufil/i18n'
import { screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'

import { DataTable } from '@/components/data-table'

const { renderWithRouter } = await import('@/test-router')
const { OrganizationMembersCell, OrganizationNameCell, OrganizationState } = await import(
	'./organization-cells'
)
const { useInviteColumns } = await import('./org-invite-columns')

type Invite = import('./org-invite-columns').Invite
type Organization = import('./organization-menu').AdoptionOrganization

const i18n = createI18nInstance('fr')
const render = (ui: ReactNode) =>
	renderWithRouter(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>)

const organization = {
	id: 'org-1',
	name: 'Secours du Val',
	tag: 'SDV',
	logoUrl: null,
	memberCount: 8,
	members: [{ id: 'u1', name: 'Gaël Morin', image: null }],
} as unknown as Organization

describe('Organisations list cells', () => {
	it('writes the state in words next to its dot', async () => {
		await render(<OrganizationState health="bad" state="neverUsed" />)
		expect(screen.getByText('Jamais utilisée')).toBeTruthy()
	})

	it('reads the members once, with their number', async () => {
		await render(<OrganizationMembersCell organization={organization} />)
		expect(screen.getByRole('img', { name: '8 membres' })).toBeTruthy()
	})

	it('links the name to the fiche, the tag under it', async () => {
		await render(<OrganizationNameCell organization={organization} />)
		expect(screen.getByRole('link', { name: 'Secours du Val' }).getAttribute('href')).toBe(
			'/instance-admin/organizations/org-1',
		)
		expect(screen.getAllByText('SDV')).toHaveLength(2) // the sigle, hidden, then the tag line
	})
})

const invite = (overrides: Partial<Invite>): Invite =>
	({
		id: crypto.randomUUID(),
		email: 'president@example.org',
		tier: 'FREE',
		status: 'pending',
		expiresAt: new Date('2026-12-14'),
		createdByName: 'Dana Lefèvre',
		createdByEmail: null,
		organizationName: null,
		organizationTag: null,
		organizationLogoUrl: null,
		...overrides,
	}) as Invite

function InviteTable({ rows }: { rows: Invite[] }) {
	const columns = useInviteColumns()
	return <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />
}

describe('Invitations columns', () => {
	it('« Renvoyer » on an expired invitation opens the window filled, and only there', async () => {
		await render(
			<InviteTable
				rows={[
					invite({ status: 'expired', email: 'secretariat@example.org', tier: 'TRIAL' }),
					invite({ status: 'pending', email: 'accueil@example.org' }),
				]}
			/>,
		)
		const links = screen.getAllByRole('link', { name: /^Renvoyer l'invitation/ })
		expect(links).toHaveLength(1)
		const href = new URL(links[0]?.getAttribute('href') ?? '', 'http://localhost')
		expect(href.pathname).toBe('/instance-admin/organizations/invitations')
		expect(href.searchParams.get('create')).toBe('true')
		expect(href.searchParams.get('email')).toBe('secretariat@example.org')
		expect(href.searchParams.get('tier')).toBe('TRIAL')
	})

	it('a used invitation shows the Organisation it created, the address under it', async () => {
		await render(
			<InviteTable
				rows={[
					invite({
						status: 'used',
						email: 'contact@example.org',
						organizationName: 'Cordée Sud',
						organizationTag: 'CS',
					}),
				]}
			/>,
		)
		expect(screen.getByText('Cordée Sud')).toBeTruthy()
		expect(screen.getByText('contact@example.org')).toBeTruthy()
	})
})
