import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: undefined }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@tanstack/react-router', () => ({ Link: () => null }))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))
vi.mock('@/hooks/use-invalidate-on-success', () => ({ useInvalidateOnSuccess: () => vi.fn() }))
vi.mock('react-i18next', () => ({
	useTranslation: () => ({ t: (key: string) => key }),
	Trans: ({ i18nKey }: { i18nKey: string }) => i18nKey,
}))

const workspace = {
	operationId: 'op-1',
	operation: { status: 'ACTIVE' as 'ACTIVE' | 'CLOSED', closedAt: null },
	members: [],
	canManageOps: true,
	isOperationAdmin: true,
	readOnly: false,
	organization: { id: 'org-1', name: 'Secours du Val', myRole: 'ADMIN' },
}
vi.mock('./workspace-context', () => ({ useOperationWorkspace: () => workspace }))

const { TypesCreateButton } = await import('./parametres-types-sections')
const { FromTemplatesButton } = await import('./parametres-types-banner')

function renderActions() {
	return render(
		<>
			<FromTemplatesButton catalog="asset" />
			<TypesCreateButton section="types-moyens" />
			<TypesCreateButton section="types-poi" />
			<TypesCreateButton section="types-zones" />
		</>,
	)
}

// A Membre, or anyone on a closed Operation, reads the Types with nothing to add.
describe('Types sections of a read-only Operation', () => {
	beforeEach(() => {
		workspace.operation.status = 'ACTIVE'
		workspace.canManageOps = true
		workspace.isOperationAdmin = true
	})

	it('offers an Admin "Reprendre un modèle" and the create buttons', () => {
		expect(renderActions().container.textContent).not.toBe('')
	})

	it('offers an Éditeur the same, the Types being theirs too', () => {
		workspace.isOperationAdmin = false
		expect(renderActions().container.textContent).not.toBe('')
	})

	it('offers a Membre nothing', () => {
		workspace.canManageOps = false
		workspace.isOperationAdmin = false
		expect(renderActions().container.textContent).toBe('')
	})

	it('offers nothing on a closed Operation, even to an Admin', () => {
		workspace.operation.status = 'CLOSED'
		expect(renderActions().container.textContent).toBe('')
	})
})
