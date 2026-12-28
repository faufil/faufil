import { createI18nInstance } from '@faufil/i18n'
import { render } from '@testing-library/react'
import { beforeAll, vi } from 'vitest'

import { sampleTree } from '@/lib/layer-tree/fixtures'

import type { WireLayerLink } from './linked/use-layer-links'

// LayersPanel test scaffolding: the tree query answers `treeData`, each mutation is a
// spy reachable by its tRPC path, `renderPanel` mounts it with a spied layer workspace.

export const treeData = sampleTree()
const mutates: Record<string, ReturnType<typeof vi.fn>> = {}
export function mutateFor(path: string) {
	mutates[path] ??= vi.fn()
	return mutates[path]
}
export function resetMutations() {
	for (const key of Object.keys(mutates)) delete mutates[key]
}

vi.mock('@tanstack/react-query', () => ({
	useQuery: () => ({ data: treeData, isError: false, refetch: vi.fn() }),
	useMutation: (options: { __path: string }) => ({
		mutate: mutateFor(options.__path),
		isPending: false,
	}),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

// `trpc.layer.move.mutationOptions(...)` becomes `{ __path: 'layer.move' }`.
function makeTrpc(path: string[]): unknown {
	return new Proxy(() => ({}), {
		get: (_target, key: string) => {
			if (key === 'mutationOptions') return () => ({ __path: path.join('.') })
			if (key === 'queryOptions' || key === 'queryKey') return () => ({})
			return makeTrpc([...path, key])
		},
	})
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeTrpc([]) }))
vi.mock('@/components/map-layer-dialogs', () => import('./layers-panel.test-dialogs'))
vi.mock('../import-wizard-dialog', () => ({ ImportWizardDialog: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { LayersPanel } = await import('./layers-panel')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

export function makeLayerWorkspace() {
	return {
		visibilityOverrides: {},
		toggleLocalVisibility: vi.fn(),
		sourceOpacity: {},
		setSourceOpacity: vi.fn(),
		resetLocalVisibility: vi.fn(),
		forgetUnknownRows: vi.fn(),
		frameTarget: null,
		frameLayerItem: vi.fn(),
		selectedLayerItemId: null as string | null,
		selectLayerItem: vi.fn(),
		calquesTabOpen: true,
		setCalquesTabOpen: vi.fn(),
		calquesPanelCollapsed: false,
		setCalquesPanelCollapsed: vi.fn(),
		drawTool: null,
		setDrawTool: vi.fn(),
		drawLayerId: null,
		setDrawLayerId: vi.fn(),
		editingShapeId: null,
		setEditingShapeId: vi.fn(),
		stylePreview: null,
		setStylePreview: vi.fn(),
		imagePlacement: {
			draft: null,
			startNew: vi.fn(),
			startExisting: vi.fn(),
			update: vi.fn(),
			reset: vi.fn(),
			close: vi.fn(),
		},
	}
}

export function renderPanel(
	canEdit: boolean | 'editor',
	layerWorkspace = makeLayerWorkspace(),
	links?: ReadonlyMap<string, WireLayerLink>,
) {
	render(
		<I18nextProvider i18n={i18n}>
			<LayersPanel
				operationId="op"
				canEdit={canEdit !== false}
				isOperationAdmin={canEdit === true}
				perimeter={null}
				poiTypes={[]}
				zoneTypes={[]}
				layerWorkspace={layerWorkspace}
				linksByLayerId={links}
				onLocate={vi.fn()}
			/>
		</I18nextProvider>,
	)
	return layerWorkspace
}
