import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { feature, layer } from '@/lib/layer-tree/fixtures'
import type { WireLayerFeature, WireLayerTree } from '@/lib/layer-tree/types'

const toast = vi.fn()
vi.mock('sonner', () => ({ toast: Object.assign(toast, { success: vi.fn(), error: vi.fn() }) }))

vi.mock('@tanstack/react-query', () => ({
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))

function makeTrpc(): unknown {
	return new Proxy(() => ({}), { get: () => makeTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeTrpc() }))
vi.mock('./convert-feature-dialog', () => ({ ConvertFeatureDialog: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { LayerFeatureSheet } = await import('./layer-feature-sheet')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const updateFeature = vi.fn()

function renderSheet(subject: WireLayerFeature, { canEdit = true }: { canEdit?: boolean } = {}) {
	const tree: WireLayerTree = {
		layers: [layer('L1', null, 'Secteurs')],
		features: [subject],
		sources: [],
	}
	const props = {
		operationId: 'op',
		tree,
		canEdit,
		mutations: {
			updateFeature: { mutate: updateFeature },
			deleteFeature: { mutate: vi.fn() },
		} as never,
		members: [{ userId: 'u1', userName: 'Camille Martin' }],
		poiTypes: [{ id: 'pt', name: 'Point d’écoute' }],
		zoneTypes: [{ id: 'zt', name: 'Secteur' }],
		layerWorkspace: {
			selectLayerItem: vi.fn(),
			setEditingShapeId: vi.fn(),
			editingShapeId: null,
		} as never,
		onLocate: vi.fn(),
	}
	const view = (current: WireLayerFeature) => (
		<I18nextProvider i18n={i18n}>
			<LayerFeatureSheet {...props} feature={current} tree={{ ...tree, features: [current] }} />
		</I18nextProvider>
	)
	const utils = render(view(subject))
	return { ...utils, rerenderWith: (next: WireLayerFeature) => utils.rerender(view(next)) }
}

const polygon: WireLayerFeature = {
	...feature('F1', 'L1', 'Secteur Vernes ouest'),
	geometry: {
		type: 'Polygon',
		coordinates: [
			[
				[0, 0],
				[0.001, 0],
				[0.001, 0.001],
				[0, 0.001],
				[0, 0],
			],
		],
	},
	description: 'Berges ouest',
	properties: { responsable: 'Équipe Vernes' },
	createdByUserId: 'u1',
}

beforeEach(() => {
	updateFeature.mockReset()
	toast.mockReset()
})

describe('LayerFeatureSheet', () => {
	it('shows the Objet, its attributes and its author', () => {
		renderSheet(polygon)
		expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('Secteur Vernes ouest')
		expect((screen.getByDisplayValue('responsable') as HTMLInputElement).value).toBe('responsable')
		expect(screen.getByText(/Dessiné par Camille Martin/)).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Convertir en Zone' })).toBeTruthy()
	})

	it('offers no conversion for a line', () => {
		renderSheet({
			...polygon,
			geometry: {
				type: 'LineString',
				coordinates: [
					[0, 0],
					[1, 1],
				],
			},
		})
		expect(screen.queryByRole('button', { name: /Convertir/ })).toBeNull()
	})

	it('is read-only for someone who cannot edit', () => {
		renderSheet(polygon, { canEdit: false })
		expect((screen.getByLabelText('Nom') as HTMLInputElement).readOnly).toBe(true)
		expect(screen.queryByRole('button', { name: 'Supprimer' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Modifier la forme' })).toBeNull()
		expect(screen.queryByRole('button', { name: 'Ajouter un attribut' })).toBeNull()
	})

	it('saves a renamed Objet when the field is left, and only that field', () => {
		renderSheet(polygon)
		const name = screen.getByLabelText('Nom')
		fireEvent.change(name, { target: { value: 'Secteur Vernes est' } })
		fireEvent.blur(name)
		expect(updateFeature).toHaveBeenCalledTimes(1)
		expect(updateFeature.mock.calls[0]?.[0]).toEqual({ id: 'F1', name: 'Secteur Vernes est' })
	})

	it('does not send anything when a field is left unchanged', () => {
		renderSheet(polygon)
		fireEvent.blur(screen.getByLabelText('Nom'))
		expect(updateFeature).not.toHaveBeenCalled()
	})

	it('tells the user when they overwrite a value someone else saved meanwhile', () => {
		const { rerenderWith } = renderSheet(polygon)
		const description = screen.getByLabelText('Description')
		fireEvent.change(description, { target: { value: 'Ma version' } })
		// Someone else saves the description while it is being edited here.
		rerenderWith({ ...polygon, description: 'Sa version', updatedAt: '2026-12-20T11:00:00.000Z' })
		expect((screen.getByLabelText('Description') as HTMLTextAreaElement).value).toBe('Ma version')

		fireEvent.blur(screen.getByLabelText('Description'))
		const [, options] = updateFeature.mock.calls[0] as [unknown, { onSuccess: () => void }]
		options.onSuccess()
		expect(toast).toHaveBeenCalledTimes(1)
		expect(toast.mock.calls[0]?.[0]).toBe("Objet modifié par quelqu'un d'autre")
	})

	it('takes a change saved elsewhere into a field the user has not touched', () => {
		const { rerenderWith } = renderSheet(polygon)
		rerenderWith({ ...polygon, name: 'Renommé ailleurs', updatedAt: '2026-12-20T11:00:00.000Z' })
		expect((screen.getByLabelText('Nom') as HTMLInputElement).value).toBe('Renommé ailleurs')
	})
})
