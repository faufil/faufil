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
vi.mock('./workspace-context', () => ({ useOperationWorkspace: () => workspace }))

const { TypesSubtitle } = await import('./parametres-types-banner')
const { ZoneRouteEffectCell } = await import('./parametres-zone-types-section')

// The head and the routes column of the Type pages.
describe('Type pages of the Operation settings, head and routes column', () => {
	beforeEach(() => {
		workspace.organization.myRole = 'ADMIN'
	})

	it('links the subtitle to the Templates for a member of the Organization', () => {
		render(<TypesSubtitle catalog="poi" />)
		expect(screen.getByText('workspace.parametres.types.subtitleLinked')).toBeDefined()
	})

	it('keeps the subtitle unlinked outside the Organization', () => {
		workspace.organization.myRole = null
		render(<TypesSubtitle catalog="zone" />)
		expect(screen.getByText('workspace.parametres.types.subtitle')).toBeDefined()
	})

	it.each([
		['interdite', 'zoneTypes.routeEffect.avoided'],
		['information', 'zoneTypes.routeEffect.none'],
	] as const)('shows a %s Zone Type as %s, never repeating "Interdite"', (kind, label) => {
		render(<ZoneRouteEffectCell kind={kind} />)
		expect(screen.getByText(label)).toBeDefined()
	})
})
