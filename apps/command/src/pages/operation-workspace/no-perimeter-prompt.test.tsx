import { render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NoPerimeterPrompt } from './no-perimeter-prompt'

const data = vi.hoisted(() => ({
	positions: [] as unknown[] | undefined,
	pois: [] as { lat: number | null; lon: number | null }[] | undefined,
	perimeter: null as { west: number; south: number; east: number; north: number } | null,
	canEdit: true,
}))

vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		position: { listCurrent: { queryOptions: () => ({ key: 'positions' }) } },
		poi: { list: { queryOptions: () => ({ key: 'pois' }) } },
	}),
}))
vi.mock('@tanstack/react-query', () => ({
	useQuery: ({ key }: { key: 'positions' | 'pois' }) => ({ data: data[key] }),
}))
vi.mock('./workspace-context', () => ({
	useOperationWorkspace: () => ({
		operationId: 'op-1',
		operation: { perimeter: data.perimeter },
		phoneSheet: { mapInset: 0 },
	}),
}))
vi.mock('./parametres-access', () => ({
	useSettingsAccess: () => ({ canEdit: data.canEdit }),
}))
vi.mock('./parametres-link', () => ({
	ParametresLink: ({
		section,
		operationId,
		...props
	}: ComponentProps<'a'> & { section: string; operationId: string }) => (
		<a href={`/operations/${operationId}/parametres/${section}`} {...props} />
	),
}))

const PERIMETER = { west: 2, south: 48, east: 3, north: 49 }

describe('NoPerimeterPrompt', () => {
	beforeEach(() => {
		data.positions = []
		data.pois = []
		data.perimeter = null
		data.canEdit = true
	})

	it('links whoever may set the Périmètre to Paramètres › Zone', () => {
		render(<NoPerimeterPrompt />)
		expect(screen.getByRole('link').getAttribute('href')).toBe('/operations/op-1/parametres/zone')
	})

	it('shows nothing to someone who may not set it, such as a Membre', () => {
		data.canEdit = false
		render(<NoPerimeterPrompt />)
		expect(screen.queryByRole('link')).toBeNull()
	})

	it('goes away once the Opération has a Périmètre or a position', () => {
		data.perimeter = PERIMETER
		const { rerender } = render(<NoPerimeterPrompt />)
		expect(screen.queryByRole('link')).toBeNull()
		data.perimeter = null
		data.positions = [{ lat: 45, lon: 5 }]
		rerender(<NoPerimeterPrompt />)
		expect(screen.queryByRole('link')).toBeNull()
	})
})
