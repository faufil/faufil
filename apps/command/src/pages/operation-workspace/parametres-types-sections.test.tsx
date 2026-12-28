import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

function makeTrpcProxy(): unknown {
	return new Proxy(() => {}, {
		get: (_target, prop) =>
			prop === 'queryOptions' || prop === 'mutationOptions' ? () => ({}) : makeTrpcProxy(),
	})
}

const workspace = {
	operationId: 'op-1',
	canManageOps: true,
	readOnly: false,
	organization: { id: 'org-1', name: 'Secours du Val', myRole: 'ADMIN' as string | null },
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: undefined }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: ReactNode }) => <a href="/models">{children}</a>,
}))
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeTrpcProxy() }))
vi.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key }),
	Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}))
// Menus open on pointer events jsdom doesn't fire: render their items inline.
vi.mock('@/components/ui/dropdown-menu', () => {
	const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>
	return {
		DropdownMenu: Pass,
		DropdownMenuTrigger: Pass,
		DropdownMenuContent: Pass,
		DropdownMenuItem: Pass,
	}
})
vi.mock('./workspace-context', () => ({ useOperationWorkspace: () => workspace }))

const { TypeRowMenu } = await import('./parametres-type-row-menu')
const { FromTemplatesButton } = await import('./parametres-types-banner')

function renderMenu() {
	render(
		<TypeRowMenu
			catalog="asset"
			typeId="t-1"
			name="Ambulance"
			onEdit={vi.fn()}
			onDelete={vi.fn()}
		/>,
	)
}

describe('Type pages of the Operation settings', () => {
	beforeEach(() => {
		workspace.canManageOps = true
		workspace.readOnly = false
		workspace.organization.myRole = 'ADMIN'
	})

	it('offers "Enregistrer comme modèle" to an Admin of the owning Organization', () => {
		renderMenu()
		expect(screen.getByText('workspace.parametres.types.saveAsTemplate')).toBeDefined()
	})

	it('hides "Enregistrer comme modèle" from an Editor of the Organization', () => {
		workspace.organization.myRole = 'EDITOR'
		renderMenu()
		expect(screen.queryByText('workspace.parametres.types.saveAsTemplate')).toBeNull()
		expect(screen.getByText('common.edit')).toBeDefined()
	})

	it('offers "Reprendre un modèle" to an Operation Editor', () => {
		render(<FromTemplatesButton catalog="poi" />)
		expect(screen.getByText('workspace.parametres.types.fromTemplates')).toBeDefined()
	})

	it('hides "Reprendre un modèle" from a read-only viewer', () => {
		workspace.canManageOps = false
		render(<FromTemplatesButton catalog="zone" />)
		expect(screen.queryByText('workspace.parametres.types.fromTemplates')).toBeNull()
	})
})
