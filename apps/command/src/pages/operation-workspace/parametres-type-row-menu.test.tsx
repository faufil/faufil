import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

// On a phone, where nothing is dragged, the ⋯ of a Type moves it.
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: vi.fn() }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({ typeTemplateCopy: { saveAsTemplate: { mutationOptions: () => ({}) } } }),
}))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/components/ui/dropdown-menu', () => {
	const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>
	const Item = ({ children, onSelect }: { children?: ReactNode; onSelect?: () => void }) => (
		<button type="button" onClick={onSelect}>
			{children}
		</button>
	)
	return {
		DropdownMenu: Pass,
		DropdownMenuTrigger: Pass,
		DropdownMenuContent: Pass,
		DropdownMenuItem: Item,
	}
})
vi.mock('./workspace-context', () => ({
	useOperationWorkspace: () => ({ organization: { myRole: 'EDITOR' } }),
}))

const { TypeRowMenu } = await import('./parametres-type-row-menu')

const renderMenu = (moves?: { up?: () => void; down?: () => void }) =>
	render(
		<TypeRowMenu
			catalog="poi"
			typeId="t-2"
			name="Abri"
			onEdit={vi.fn()}
			onDelete={vi.fn()}
			moves={moves}
		/>,
	)

describe('TypeRowMenu moves', () => {
	it('has no « Monter » nor « Descendre » on the desktop', () => {
		renderMenu()
		expect(screen.queryByText('workspace.parametres.types.moveUp')).toBeNull()
		expect(screen.queryByText('workspace.parametres.types.moveDown')).toBeNull()
	})

	it('offers the moves it is given, and runs them', () => {
		const up = vi.fn()
		renderMenu({ up })
		screen.getByText('workspace.parametres.types.moveUp').click()
		expect(up).toHaveBeenCalledOnce()
		expect(screen.queryByText('workspace.parametres.types.moveDown')).toBeNull()
	})
})
