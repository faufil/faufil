import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

function makeTrpcProxy(): unknown {
	return new Proxy(() => {}, {
		get: (_target, prop) =>
			prop === 'queryOptions' || prop === 'mutationOptions' ? () => ({}) : makeTrpcProxy(),
	})
}

const poiTypes = [
	{ id: 'pt-1', name: 'Poste', icon: 'MapPin', color: '#2563eb', dangerous: false },
	{ id: 'pt-2', name: 'Danger', icon: 'MapPin', color: '#dc2626', dangerous: true },
]
const workspace = {
	operationId: 'op-1',
	canManageOps: true,
	readOnly: false,
	poiTypes,
	organization: { id: 'org-1', name: 'Secours du Val', myRole: 'ADMIN' },
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: undefined }),
	useMutation: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@tanstack/react-router', () => ({ useBlocker: () => ({ status: 'idle' }) }))
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeTrpcProxy() }))
vi.mock('@/hooks/use-invalidate-on-success', () => ({ useInvalidateOnSuccess: () => vi.fn() }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
// The list without drag and drop, and menus inline (jsdom fires no pointer events).
vi.mock('@/components/sortable-entity-grid', () => ({
	SortableEntityGrid: ({
		items,
		renderItem,
	}: {
		items: { id: string }[]
		renderItem: (item: never) => ReactNode
	}) => (
		<ul>
			{items.map((item) => (
				<li key={item.id}>{renderItem(item as never)}</li>
			))}
		</ul>
	),
}))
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

const { PoiTypesSection } = await import('./parametres-poi-types-section')

const nameField = () => screen.getByLabelText('poiTypes.name') as HTMLInputElement

function openAndType(value: string) {
	render(<PoiTypesSection />)
	fireEvent.click(screen.getByText('Poste'))
	fireEvent.change(nameField(), { target: { value } })
}

// The POI Type panel never loses what was typed without a confirmation.
describe('POI Types of the Operation settings', () => {
	it('asks before switching to another Type with something typed, and keeps it on cancel', async () => {
		openAndType('Poste avancé')
		fireEvent.click(screen.getByText('Danger'))
		expect(await screen.findByText('workspace.parametres.types.discard.title')).toBeDefined()
		fireEvent.click(screen.getByText('workspace.parametres.types.discard.cancel'))
		await waitFor(() => expect(nameField().value).toBe('Poste avancé'))
	})

	it('switches once the loss is confirmed', async () => {
		openAndType('Poste avancé')
		fireEvent.click(screen.getByText('Danger'))
		fireEvent.click(await screen.findByText('workspace.parametres.types.discard.confirm'))
		await waitFor(() => expect(nameField().value).toBe('Danger'))
	})

	it('closes on Échap at once when nothing is typed', () => {
		render(<PoiTypesSection />)
		fireEvent.click(screen.getByText('Poste'))
		fireEvent.keyDown(nameField(), { key: 'Escape' })
		expect(screen.queryByLabelText('poiTypes.name')).toBeNull()
	})

	it('asks before Fermer drops what was typed', async () => {
		openAndType('Poste avancé')
		fireEvent.click(screen.getByLabelText('common.close'))
		expect(await screen.findByText('workspace.parametres.types.discard.title')).toBeDefined()
	})

	it('warns under the name when another Type carries it', () => {
		openAndType('danger')
		expect(screen.getByText('typeNames.taken')).toBeDefined()
	})
})
