import { act, render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

function makeTrpcProxy(): unknown {
	return new Proxy(() => {}, {
		get: (_target, prop) => (prop === 'queryOptions' ? () => ({}) : makeTrpcProxy()),
	})
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: undefined, isError: false, refetch: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeTrpcProxy() }))
vi.mock('@/lib/auth-client', () => ({ authClient: { useSession: () => ({ data: null }) } }))
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@/components/ui/tooltip', () => ({
	Tooltip: () => null,
	TooltipContent: () => null,
	TooltipTrigger: () => null,
}))
vi.mock('@/hooks/use-time-travel-playback', () => ({
	useTimeTravelPlayback: () => ({ isLive: true }),
}))

let publish: ((ids: ReadonlySet<string>) => void) | undefined
let mapFiltered: ReadonlySet<string> | undefined
vi.mock('@/pages/operation-workspace/equipes-panel', () => ({
	EquipesPanel: (props: { onFilteredOutAssetIdsChange?: (ids: ReadonlySet<string>) => void }) => {
		publish = props.onFilteredOutAssetIdsChange
		return null
	},
}))
vi.mock('@/pages/operation-workspace/operation-map', () => ({
	OperationMap: (props: { filteredOutAssetIds?: ReadonlySet<string> }) => {
		mapFiltered = props.filteredOutAssetIds
		return null
	},
}))
vi.mock('@/pages/operation-workspace/journal-panel', () => ({ JournalPanel: () => null }))
vi.mock('@/pages/operation-workspace/messages-panel', () => ({ MessagesPanel: () => null }))
vi.mock('@/pages/operation-workspace/poi-panel', () => ({ PoiPanel: () => null }))
vi.mock('@/pages/operation-workspace/time-travel-scrubber', () => ({
	TimeTravelScrubber: () => null,
}))

// The real context, with just enough of an Operation for the shell to render.
vi.mock('./public-operation-workspace-context', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./public-operation-workspace-context')>()
	return {
		...actual,
		useProvidePublicOperationWorkspace: (operationId: string) => ({
			...actual.useProvidePublicOperationWorkspace(operationId),
			operation: { id: 'op-1', name: 'Demo', owningOrganizationId: 'org-1' } as never,
		}),
	}
})

const { PublicOperationWorkspace } = await import('./public-operation-workspace')

// « Moyens écartés estompés sur la carte » holds on the public link too.
describe('public link, Coordination filter', () => {
	it('carries the ruled-out Moyens from the panel to the map', () => {
		render(<PublicOperationWorkspace operationId="op-1" />)

		act(() => publish?.(new Set(['a1'])))

		expect(mapFiltered).toEqual(new Set(['a1']))
	})
})
