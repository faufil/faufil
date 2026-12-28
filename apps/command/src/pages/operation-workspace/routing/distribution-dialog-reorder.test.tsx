import { createI18nInstance } from '@faufil/i18n'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Nouveau routage », étape 2: the order changed by hand before « Appliquer ».
const poi = (id: string, name: string, lat: number) => ({
	id,
	name,
	address: null,
	poiTypeId: 't1',
	dangerous: false,
	lat,
	lon: 5,
})
const data: Record<string, unknown> = {
	positions: ['a', 'c'].map((assetId) => ({ assetId, lat: 45, lon: 5 })),
	tours: [
		{
			assetId: 'a',
			head: { id: 'h1', poiId: 'p1', targetAssetId: null },
			stops: [{ poiId: 'p2' }, { poiId: 'p3' }],
			legs: null,
		},
	],
	pois: [
		poi('p1', 'Roselière', 45),
		poi('p2', 'Observatoire', 46),
		poi('p3', 'Plage', 47),
		poi('p4', 'Digue', 48),
		poi('q1', 'Q1', 41),
		poi('q2', 'Q2', 42),
		poi('q3', 'Q3', 43),
	],
}

const stop = (poiId: string, eta: string, change: 'added' | 'kept') => ({
	poiId,
	pinned: false,
	eta,
	change,
})
const proposal = {
	tours: [
		{
			assetId: 'a',
			headPoiId: 'p1',
			stops: [
				stop('p2', '2026-12-21T10:00:00Z', 'kept'),
				stop('p3', '2026-12-21T10:10:00Z', 'kept'),
				stop('p4', '2026-12-21T10:20:00Z', 'added'),
			],
			removedPoiIds: [],
			totalDurationSeconds: 600,
			totalDistanceMeters: 1200,
		},
		{
			assetId: 'c',
			headPoiId: null,
			stops: [
				stop('q1', '2026-12-21T09:00:00Z', 'added'),
				stop('q2', '2026-12-21T09:10:00Z', 'added'),
				stop('q3', '2026-12-21T09:20:00Z', 'added'),
			],
			removedPoiIds: [],
			totalDurationSeconds: 1200,
			totalDistanceMeters: 3000,
		},
	],
	unassigned: [],
	excluded: [],
	stateToken: 'token',
}

const propose = vi.fn((_input: unknown, callbacks: { onSuccess: (result: unknown) => void }) =>
	callbacks.onSuccess(proposal),
)
const applyProposal = vi.fn()
// Each call waits for the test to answer it.
let answers: { resolve: (value: unknown) => void; reject: (error: unknown) => void }[] = []
const evaluateOrder = vi.fn(
	() =>
		new Promise((resolve, reject) => {
			answers.push({ resolve, reject })
		}),
)

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { __name: string }) => ({
		data: data[options.__name] ?? [],
		isLoading: false,
		isError: false,
	}),
	useMutation: (options: { __name: string }) =>
		options.__name === 'propose'
			? { mutate: propose, isPending: false, isError: false, reset: vi.fn() }
			: options.__name === 'evaluateOrder'
				? { mutateAsync: evaluateOrder }
				: { mutate: applyProposal, error: null, isError: false, isPending: false, reset: vi.fn() },
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

function procedure(name: string) {
	return {
		queryKey: () => [name],
		queryOptions: () => ({ __name: name }),
		mutationOptions: () => ({ __name: name }),
	}
}
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		tour: { list: procedure('tours') },
		poi: { list: procedure('pois') },
		poiAssignment: { listRoutes: procedure('routes'), listActive: procedure('active') },
		position: { listCurrent: procedure('positions') },
		distribution: new Proxy({}, { get: (_router, name) => procedure(String(name)) }),
	}),
}))
vi.mock('react-map-gl/maplibre', () => import('./distribution-dialog.test-map'))
// A pointer drag can't be played in jsdom (no layout): the test hands dnd-kit's own
// `onDragEnd` the drop it would report.
const drops = new Map<string, (event: unknown) => void>()
vi.mock('@dnd-kit/core', async (importOriginal) => {
	const original = await importOriginal<typeof import('@dnd-kit/core')>()
	return {
		...original,
		DndContext: (props: ComponentProps<typeof original.DndContext>) => {
			// By the card's POIs, whatever their order: the latest render's handler wins.
			const items = (props.children as { props?: { items?: string[] } })?.props?.items ?? []
			const key = [...items].sort().join()
			if (props.onDragEnd) drops.set(key, props.onDragEnd as (event: unknown) => void)
			return <original.DndContext {...props} />
		},
	}
})

const { I18nextProvider } = await import('react-i18next')
const { DistributionDialog } = await import('./distribution-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const moyen = (id: string, name: string) => ({
	id,
	name,
	profile: 'pedestrian' as const,
	teamId: null,
	statusId: 'available',
	statusCode: 'available' as const,
	statusLabel: 'Disponible',
})
const onClose = vi.fn()

function openReview() {
	render(
		<I18nextProvider i18n={i18n}>
			<DistributionDialog
				operationId="op"
				moyens={[moyen('a', 'Kangoo'), moyen('c', 'Vélo')]}
				teams={[]}
				poiTypes={[{ id: 't1', name: 'Écoute', color: '#f00' }]}
				onClose={onClose}
			/>
		</I18nextProvider>,
	)
	fireEvent.click(screen.getByRole('button', { name: 'Proposer une répartition' }))
}

const cardOf = (name: string) =>
	screen
		.getAllByTestId('proposal')
		.find((card) => card.querySelector('h4')?.textContent === name) ?? (null as never)
// Each row as « rank name badge time ».
const rows = (name: string) =>
	within(cardOf(name))
		.getAllByRole('listitem')
		.map((row) => row.textContent ?? '')
const handle = (name: string) => screen.getByRole('button', { name: `Déplacer ${name}` })
const time = (iso: string) =>
	new Date(iso).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' })
const dragOnto = (active: string, over: string) => {
	const drop = [...drops].find(([key]) => key.split(',').includes(active))?.[1]
	act(() => drop?.({ active: { id: active }, over: { id: over } }))
}
const answer = async (index: number, value: unknown) => {
	await act(async () => answers[index]?.resolve(value))
}
const applied = () => applyProposal.mock.calls[0]?.[0]?.tours

beforeEach(() => {
	vi.clearAllMocks()
	answers = []
	drops.clear()
})

describe('DistributionDialog, order changed by hand', () => {
	it('moves the 3rd POI first by dragging, and « Appliquer » sends that order', () => {
		openReview()
		dragOnto('q3', 'q1')
		expect(rows('Vélo').map((row) => row.slice(0, 3))).toEqual(['1Q3', '2Q1', '3Q2'])
		expect(evaluateOrder).toHaveBeenCalledWith({
			operationId: 'op',
			assetId: 'c',
			poiIds: ['q3', 'q1', 'q2'],
		})
		// No time, duration, distance or end until the order is evaluated.
		expect(rows('Vélo').every((row) => row.endsWith('—'))).toBe(true)
		expect(within(cardOf('Vélo')).getByText(/· —/)).toBeTruthy()
		expect(screen.getByText('fin estimée —')).toBeTruthy()

		fireEvent.click(screen.getByRole('button', { name: 'Appliquer' }))
		expect(applied()).toEqual([
			{ assetId: 'a', poiIds: ['p2', 'p3', 'p4'] },
			{ assetId: 'c', poiIds: ['q3', 'q1', 'q2'] },
		])
	})

	it('does the same with the keyboard, and Escape puts back without closing the window', () => {
		openReview()
		const q3 = handle('Q3')
		q3.focus()
		fireEvent.keyDown(q3, { key: ' ' })
		fireEvent.keyDown(handle('Q3'), { key: 'ArrowUp' })
		fireEvent.keyDown(handle('Q3'), { key: 'ArrowUp' })
		expect(document.activeElement).toBe(handle('Q3'))
		fireEvent.keyDown(handle('Q3'), { key: ' ' })
		expect(evaluateOrder).toHaveBeenLastCalledWith({
			operationId: 'op',
			assetId: 'c',
			poiIds: ['q3', 'q1', 'q2'],
		})

		fireEvent.keyDown(handle('Q2'), { key: ' ' })
		fireEvent.keyDown(handle('Q2'), { key: 'ArrowUp' })
		expect(rows('Vélo').map((row) => row.slice(0, 3))).toEqual(['1Q3', '2Q2', '3Q1'])
		fireEvent.keyDown(handle('Q2'), { key: 'Escape' })
		expect(rows('Vélo').map((row) => row.slice(0, 3))).toEqual(['1Q3', '2Q1', '3Q2'])
		expect(evaluateOrder).toHaveBeenCalledTimes(1)
		expect(onClose).not.toHaveBeenCalled()
		expect(screen.getByRole('dialog')).toBeTruthy()
	})

	it('dragged back to the proposed order, it is the proposal again', () => {
		openReview()
		dragOnto('q3', 'q1')
		dragOnto('q3', 'q2')
		expect(rows('Vélo').map((row) => row.slice(0, 3))).toEqual(['1Q1', '2Q2', '3Q3'])
		expect(rows('Vélo')[0]?.endsWith(time('2026-12-21T09:00:00Z'))).toBe(true)
		expect(screen.queryByRole('button', { name: 'Revenir à l’ordre proposé' })).toBeNull()
		expect(evaluateOrder).toHaveBeenCalledTimes(1)
	})

	it('puts the POI back when the focus leaves its handle', () => {
		openReview()
		fireEvent.keyDown(handle('Q3'), { key: ' ' })
		fireEvent.keyDown(handle('Q3'), { key: 'ArrowUp' })
		fireEvent.blur(handle('Q3'))
		expect(rows('Vélo').map((row) => row.slice(0, 3))).toEqual(['1Q1', '2Q2', '3Q3'])
		expect(handle('Q3').getAttribute('aria-pressed')).toBe('false')
	})

	it('keeps the POI « En route » first, without a handle, and marks what moved', () => {
		openReview()
		expect(screen.queryByRole('button', { name: 'Déplacer Roselière' })).toBeNull()
		dragOnto('p4', 'p2')
		const shown = rows('Kangoo')
		expect(shown[0]).toContain('Roselière')
		expect(shown[0]).toContain('En route')
		expect(shown.slice(1).map((row) => row.slice(0, 2))).toEqual(['2D', '3O', '4P'])
		// « Ajouté » stays « Ajouté »; the two that lost their rank are « Déplacé ».
		expect(shown[1]).toContain('Ajouté')
		expect(shown[2]).toContain('Déplacé')
		expect(shown[3]).toContain('Déplacé')
	})

	it('shows the times of the last order, even when an older answer comes after', async () => {
		openReview()
		dragOnto('q3', 'q1')
		dragOnto('q2', 'q1')
		const late = (eta: string) => ({
			status: 'ok',
			stops: ['q1', 'q2', 'q3'].map((poiId) => ({ poiId, eta })),
			totalDurationSeconds: 60,
			totalDistanceMeters: 100,
		})
		await answer(1, late('2026-12-21T11:00:00Z'))
		await answer(0, late('2026-12-21T12:00:00Z'))
		expect(rows('Vélo').every((row) => row.endsWith(time('2026-12-21T11:00:00Z')))).toBe(true)
	})

	it('keeps the order and « Appliquer » when the times cannot be computed', async () => {
		openReview()
		dragOnto('q3', 'q1')
		await act(async () => answers[0]?.reject(new Error('ORS')))
		expect(within(cardOf('Vélo')).getByRole('alert').textContent).toContain('Heures indisponibles')
		expect(rows('Vélo').map((row) => row.slice(0, 3))).toEqual(['1Q3', '2Q1', '3Q2'])
		const apply = screen.getByRole('button', { name: 'Appliquer' }) as HTMLButtonElement
		expect(apply.disabled).toBe(false)
		fireEvent.click(apply)
		expect(applied()?.[1]).toEqual({ assetId: 'c', poiIds: ['q3', 'q1', 'q2'] })
	})

	it('« Revenir à l’ordre proposé » brings back the order and its times', async () => {
		openReview()
		expect(screen.queryByRole('button', { name: 'Revenir à l’ordre proposé' })).toBeNull()
		dragOnto('q3', 'q1')
		await answer(0, { status: 'unavailable' })
		fireEvent.click(screen.getByRole('button', { name: 'Revenir à l’ordre proposé' }))
		const shown = rows('Vélo')
		expect(shown.map((row) => row.slice(0, 3))).toEqual(['1Q1', '2Q2', '3Q3'])
		expect(shown[0]?.endsWith(time('2026-12-21T09:00:00Z'))).toBe(true)
		expect(screen.queryByRole('alert')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Revenir à l’ordre proposé' })).toBeNull()
	})
})
