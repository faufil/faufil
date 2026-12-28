import type { OperationPerimeter } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'

// Paramètres › Zone et itinéraires. The map itself (MapLibre + terra-draw) can't run
// in jsdom: it is replaced by a stand-in that reports a dragged frame through the same
// `onChange` the real one calls, and records the frame it was handed.
const updateMutate = vi.fn((_input: unknown, options?: { onSuccess?: () => void }) =>
	options?.onSuccess?.(),
)
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: updateMutate, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
	useQuery: () => ({ data: [], isPending: false }),
}))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))
const blocker = { status: 'idle' as 'idle' | 'blocked', proceed: vi.fn(), reset: vi.fn() }
vi.mock('@tanstack/react-router', () => ({ useBlocker: () => blocker }))

const DRAGGED: OperationPerimeter = { west: 5.31, south: 44.71, east: 5.47, north: 44.82 }
const mapProps: { perimeter: OperationPerimeter | null; editable: boolean }[] = []
vi.mock('./perimeter-map-editor', () => ({
	PerimeterMapEditor: (props: {
		perimeter: OperationPerimeter | null
		editable: boolean
		onChange: (perimeter: OperationPerimeter) => void
	}) => {
		mapProps.push({ perimeter: props.perimeter, editable: props.editable })
		return props.editable ? (
			<button type="button" onClick={() => props.onChange(DRAGGED)}>
				drag-handle
			</button>
		) : null
	},
}))

const { I18nextProvider } = await import('react-i18next')
const { ZoneSection } = await import('./parametres-zone-section')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => {
	updateMutate.mockClear()
	mapProps.length = 0
	blocker.status = 'idle'
	window.sessionStorage.clear()
})

const SAVED: OperationPerimeter = { west: 5.3, south: 44.7, east: 5.46, north: 44.81 }

function makeOperation(overrides: Partial<OperationRow> = {}): OperationRow {
	return {
		id: '11111111-1111-1111-1111-111111111111',
		status: 'ACTIVE',
		perimeter: SAVED,
		dangerousPoiAvoidanceRadiusMeters: 10,
		...overrides,
	} as OperationRow
}

function renderSection(operation: OperationRow = makeOperation(), editable = true) {
	const ui = (op: OperationRow) => (
		<I18nextProvider i18n={i18n}>
			<ZoneSection operation={op} editable={editable} />
		</I18nextProvider>
	)
	const view = render(ui(operation))
	return { ...view, rerenderWith: (op: OperationRow) => view.rerender(ui(op)) }
}

const save = () => screen.getByRole('button', { name: 'Enregistrer' })

describe('Périmètre', () => {
	it('keeps a dragged frame as a draft until Enregistrer, then shows the saved one', () => {
		const { rerenderWith } = renderSection()
		fireEvent.click(screen.getByText('drag-handle'))
		expect(screen.getByText('Modifié')).toBeTruthy()
		expect(updateMutate).not.toHaveBeenCalled()

		fireEvent.click(save())
		expect(updateMutate).toHaveBeenCalledWith({ id: makeOperation().id, perimeter: DRAGGED })

		// Reload: the server now holds the dragged frame, and the map shows it, unmodified.
		rerenderWith(makeOperation({ perimeter: DRAGGED }))
		expect(mapProps.at(-1)?.perimeter).toEqual(DRAGGED)
		expect(screen.queryByText('Modifié')).toBeNull()
	})

	it('Annuler goes back to the saved frame without sending anything', () => {
		renderSection()
		fireEvent.click(screen.getByText('drag-handle'))
		fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
		expect(mapProps.at(-1)?.perimeter).toEqual(SAVED)
		expect(updateMutate).not.toHaveBeenCalled()
	})

	it('sets the frame with the keyboard through Coordonnées, and names a West east of East', async () => {
		const user = userEvent.setup()
		renderSection()
		await user.click(screen.getByRole('button', { name: 'Coordonnées' }))
		const west = screen.getByLabelText('Ouest')
		await user.clear(west)
		await user.type(west, '5.5')
		expect(screen.getByRole('alert').textContent).toBe(
			"La borne Ouest doit être à l'ouest de la borne Est.",
		)
		expect((save() as HTMLButtonElement).disabled).toBe(true)

		await user.clear(west)
		await user.type(west, '5.2')
		expect(screen.queryByRole('alert')).toBeNull()
		await user.click(save())
		expect(updateMutate).toHaveBeenCalledWith({
			id: makeOperation().id,
			perimeter: { ...SAVED, west: 5.2 },
		})
	})

	it('works from the coordinates alone when the map shows nothing (no basemap)', async () => {
		const user = userEvent.setup()
		renderSection(makeOperation({ perimeter: null }))
		await user.click(screen.getByRole('button', { name: 'Coordonnées' }))
		await user.type(screen.getByLabelText('Ouest'), '5.3')
		await user.type(screen.getByLabelText('Sud'), '44.7')
		await user.type(screen.getByLabelText('Est'), '5.46')
		await user.type(screen.getByLabelText('Nord'), '44.81')
		await user.click(save())
		expect(updateMutate).toHaveBeenCalledWith({ id: makeOperation().id, perimeter: SAVED })
	})

	it('asks before removing the frame', () => {
		renderSection()
		fireEvent.click(screen.getByRole('button', { name: 'Retirer' }))
		expect(updateMutate).not.toHaveBeenCalled()
		const dialog = screen.getByRole('alertdialog')
		fireEvent.click(within(dialog).getByRole('button', { name: 'Retirer' }))
		expect(updateMutate).toHaveBeenCalledWith(
			{ id: makeOperation().id, perimeter: null },
			expect.anything(),
		)
	})

	it('asks before leaving with a changed frame', () => {
		const { rerenderWith } = renderSection()
		fireEvent.click(screen.getByText('drag-handle'))
		blocker.status = 'blocked'
		rerenderWith(makeOperation())
		expect(screen.getByText('Quitter sans enregistrer le périmètre ?')).toBeTruthy()
		fireEvent.click(screen.getByRole('button', { name: 'Rester' }))
		expect(blocker.reset).toHaveBeenCalled()
	})

	// An Éditeur, a Membre or a closed Operation: values, no field.
	it('shows the frame, its bounds and the distance as values when it cannot be changed', () => {
		const { rerenderWith } = renderSection(makeOperation(), false)
		const value = (label: string) => screen.getByText(label, { selector: 'dt' }).nextSibling
		expect(mapProps.at(-1)).toEqual({ perimeter: SAVED, editable: false })
		expect(
			screen.queryAllByRole('switch').length + screen.queryAllByRole('spinbutton').length,
		).toBe(0)
		expect(value('Contourner les POI dangereux')?.textContent).toBe('10 m')
		fireEvent.click(screen.getByRole('button', { name: 'Coordonnées' }))
		expect(screen.queryByRole('spinbutton')).toBeNull()
		expect(value('Ouest')?.textContent).toBe('5.3')
		expect(screen.queryByRole('button', { name: 'Proposer un cadre' })).toBeNull()
		rerenderWith(makeOperation({ dangerousPoiAvoidanceRadiusMeters: 0 }))
		expect(value('Contourner les POI dangereux')?.textContent).toBe('Désactivé')
	})
})

describe('Contourner les POI dangereux', () => {
	const radius = () => screen.getByLabelText('Distance aux POI dangereux') as HTMLInputElement
	const toggle = () => screen.getByRole('switch', { name: 'Contourner les POI dangereux' })

	it('sends nothing when the page is opened and crossed with the keyboard', async () => {
		const user = userEvent.setup()
		renderSection()
		for (let step = 0; step < 12; step++) await user.tab()
		expect(updateMutate).not.toHaveBeenCalled()
	})

	it('stores 0 when switched off, and the last distance when switched back on', () => {
		const { rerenderWith } = renderSection(
			makeOperation({ dangerousPoiAvoidanceRadiusMeters: 250 }),
		)
		fireEvent.click(toggle())
		expect(updateMutate).toHaveBeenLastCalledWith({
			id: makeOperation().id,
			dangerousPoiAvoidanceRadiusMeters: 0,
		})
		rerenderWith(makeOperation({ dangerousPoiAvoidanceRadiusMeters: 0 }))
		expect(radius().disabled).toBe(true)
		fireEvent.click(toggle())
		expect(updateMutate).toHaveBeenLastCalledWith({
			id: makeOperation().id,
			dangerousPoiAvoidanceRadiusMeters: 250,
		})
	})

	it('switches on at 10 m with no earlier distance in the session', () => {
		renderSection(makeOperation({ dangerousPoiAvoidanceRadiusMeters: 0 }))
		fireEvent.click(toggle())
		expect(updateMutate).toHaveBeenLastCalledWith({
			id: makeOperation().id,
			dangerousPoiAvoidanceRadiusMeters: 10,
		})
	})

	it('keeps a refused distance in the field with its reason', () => {
		renderSection()
		fireEvent.change(radius(), { target: { value: '0' } })
		fireEvent.blur(radius())
		expect(radius().value).toBe('0')
		expect(screen.getByRole('alert').textContent).toBe('Entre 1 et 20 000 m.')
		expect(updateMutate).not.toHaveBeenCalled()

		fireEvent.change(radius(), { target: { value: '30' } })
		fireEvent.blur(radius())
		expect(updateMutate).toHaveBeenCalledWith({
			id: makeOperation().id,
			dangerousPoiAvoidanceRadiusMeters: 30,
		})
	})
})
