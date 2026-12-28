import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const workspace = vi.hoisted(() => ({ current: {} as Record<string, unknown> }))
vi.mock('./workspace-context', () => ({ useOperationWorkspace: () => workspace.current }))
vi.mock('./parametres-faux-moyens-section', () => ({
	FauxMoyensSection: () => <p>section</p>,
}))
vi.mock('@tanstack/react-router', () => ({
	Navigate: ({ to }: { to: string }) => <p>{`redirect ${to}`}</p>,
}))

const { ParametresFauxMoyensRoute } = await import('./parametres-faux-moyens-route')

function renderWith(type: string, canManageOps: boolean, members: unknown[] | undefined) {
	workspace.current = { operationId: 'op', operation: { type }, canManageOps, members }
	render(<ParametresFauxMoyensRoute />)
}

const overview = 'redirect /operations/$operationId/parametres/vue-ensemble'

describe('ParametresFauxMoyensRoute', () => {
	it('sends the direct address of a real Opération to the overview', () => {
		renderWith('REAL', true, [])
		expect(screen.getByText(overview)).toBeDefined()
	})

	it('shows the section to a manager of a training Opération', () => {
		renderWith('TRAINING', true, [])
		expect(screen.getByText('section')).toBeDefined()
	})

	it('waits for the members before deciding on the role', () => {
		renderWith('TRAINING', false, undefined)
		expect(screen.queryByText(overview)).toBeNull()
		expect(screen.queryByText('section')).toBeNull()
	})

	it('sends a non-manager to the overview once the members are known', () => {
		renderWith('TRAINING', false, [])
		expect(screen.getByText(overview)).toBeDefined()
	})
})
