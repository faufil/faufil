import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

// The owning Organization in the Operation header (07-pendant.png).
vi.mock('@/components/ui/breadcrumb', () => ({
	BreadcrumbItem: ({ children }: { children: ReactNode }) => <li>{children}</li>,
	BreadcrumbLink: ({ children }: { children: ReactNode }) => <a href="/org">{children}</a>,
	BreadcrumbSeparator: () => <li>/</li>,
}))

const { I18nextProvider } = await import('react-i18next')
const { OwnerOrganizationCrumb } = await import('./owner-organization-crumb')
const { OperationPlannedEnd } = await import('@/components/operation-planned-end')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const organization: { name: string; tag: string; logoUrl: string | null; tier: string } = {
	name: 'Association du Val',
	tag: 'ADV',
	logoUrl: null,
	tier: 'TRIAL',
}

function renderCrumb(value: typeof organization) {
	return render(
		<I18nextProvider i18n={i18n}>
			<ul>
				<OwnerOrganizationCrumb organizationId="org-1" organization={value} />
			</ul>
		</I18nextProvider>,
	)
}

describe('OwnerOrganizationCrumb', () => {
	it('puts the logo before the name', () => {
		const { container } = renderCrumb({ ...organization, logoUrl: 'https://example.test/logo.png' })
		expect(container.querySelector('a img')?.getAttribute('src')).toBe(
			'https://example.test/logo.png',
		)
		expect(screen.getByRole('link').textContent).toBe('Association du Val')
	})
	it('shows the sigle without a logo', () => {
		renderCrumb(organization)
		expect(screen.getByRole('link').textContent).toBe('ADVAssociation du Val')
	})
	it('tags a trial Organization « Essai »', () => {
		renderCrumb(organization)
		expect(screen.getByText('Essai')).toBeTruthy()
	})
	it('outside a trial and without a planned end, only the logo is new', () => {
		renderCrumb({ ...organization, tier: 'PAID' })
		expect(screen.queryByText('Essai')).toBeNull()
		const { container } = render(
			<I18nextProvider i18n={i18n}>
				<OperationPlannedEnd operation={{ status: 'ACTIVE', plannedEndAt: null, closedAt: null }} />
			</I18nextProvider>,
		)
		expect(container.textContent).toBe('')
	})
})
