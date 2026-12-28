import { createI18nInstance } from '@faufil/i18n'
import type { ComponentProps, ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { StatusDrawer, type StatusRow } from './StatusDrawer'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

function allText(renderer: TestRenderer.ReactTestRenderer): string {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.filter((child) => typeof child === 'string')
		.join(' | ')
}

function findRowByLabel(renderer: TestRenderer.ReactTestRenderer, label: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((node) => node.findAllByType(Text).some((t) => t.props.children === label))
}

const statuses: StatusRow[] = [
	{ id: 's-av', code: 'available', label: 'Disponible', color: '#22c55e' },
	{ id: 's-er', code: 'en_route', label: 'En route', color: '#3b82f6' },
	{ id: 's-ac', code: 'active', label: 'Actif', color: '#f97316' },
	{ id: 's-un', code: 'unavailable', label: 'Indisponible', color: '#9ca3af' },
	{ id: 's-oos', code: 'out_of_service', label: 'Hors service', color: '#ef4444' },
]

const base = {
	visible: true as const,
	onClose: jest.fn(),
	statuses,
	onSelectStatusId: jest.fn(),
	onConfirmOutOfService: jest.fn(),
}

async function renderDrawer(
	props: Partial<typeof base> &
		Partial<Pick<ComponentProps<typeof StatusDrawer>, 'disabled' | 'currentCode'>> = {},
) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			withI18n(<StatusDrawer {...base} currentCode="available" {...props} />),
		)
	})
	return renderer
}

describe('StatusDrawer', () => {
	// One flat list, no "Recommandé"/"Piloté par la mission"/"Actions"
	// section titles, and no separate "ACTUEL" row above it: every status,
	// current one included, is a row of the same list, in canonical order.
	it('lists every status flat, with no section titles and no separate "ACTUEL" row', async () => {
		const renderer = await renderDrawer()
		const text = allText(renderer)
		expect(text).not.toContain('Recommandé')
		expect(text).not.toContain('Piloté par la mission')
		expect(text).not.toContain('Actions')
		expect(text).not.toContain('Actuel')
		for (const status of statuses) {
			expect(text).toContain(status.label)
		}
		// en_route is auto-managed (mission-driven) → greyed, with the
		// pedagogical hint rather than its own description.
		expect(text).toContain('Change automatiquement avec la mission')
		await act(() => renderer.unmount())
	})

	it('leaves the auto (mission-driven) statuses non-interactive', async () => {
		const renderer = await renderDrawer()
		// en_route is mission-driven and not recommended from available → disabled.
		expect(findRowByLabel(renderer, 'En route')?.props.disabled).toBe(true)
		await act(() => renderer.unmount())
	})

	// The current status is in the list itself, highlighted, rather
	// than pulled into a separate "ACTUEL" row — and isn't itself re-selectable.
	it('includes the current status in the list, highlighted and non-tappable', async () => {
		const renderer = await renderDrawer()
		expect(findRowByLabel(renderer, 'Disponible')?.props.disabled).toBe(true)
		await act(() => renderer.unmount())
	})

	// The current status was announced "indisponible" (folded into `disabled`),
	// indistinguishable from a row genuinely locked by the mission. `selected` now
	// carries "already chosen"; `disabled` is reserved for what really cannot be picked.
	it('announces the current status as selected, not disabled — distinct from a mission-locked row', async () => {
		const renderer = await renderDrawer()

		expect(findRowByLabel(renderer, 'Disponible')?.props.accessibilityState).toEqual({
			selected: true,
			disabled: false,
		})
		// en_route is mission-driven (locked), not the current status.
		expect(findRowByLabel(renderer, 'En route')?.props.accessibilityState).toEqual({
			selected: false,
			disabled: true,
		})

		await act(() => renderer.unmount())
	})

	// Reserves dotted-underline term decoration for a term
	// mentioned in passing; "Indisponible" here *is* the choice being made, so
	// its label is now a plain, non-tappable-on-its-own Text like every other
	// row's label — the Pause consequence lives in the description instead.
	it('renders "Indisponible" as a plain label, with the Pause consequence spelled out in clear', async () => {
		const renderer = await renderDrawer()
		const label = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.children === 'Indisponible')
		expect(label?.props.onPress).toBeUndefined()
		expect(allText(renderer)).toContain(
			'Pause : l’acquisition GPS s’arrête. Le Coordinateur peut vous repasser Disponible ; la position reprend dès que votre téléphone reçoit le changement',
		)
		await act(() => renderer.unmount())
	})

	it('selecting a plain status fires onSelectStatusId and closes', async () => {
		const onSelectStatusId = jest.fn()
		const onClose = jest.fn()
		const renderer = await renderDrawer({ onSelectStatusId, onClose })
		await act(() => findRowByLabel(renderer, 'Actif')?.props.onPress())
		expect(onSelectStatusId).toHaveBeenCalledWith('s-ac')
		expect(onClose).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})

	// Indisponible is an indefinite Pause applied in one tap: no
	// "Combien de temps ?" step anymore, it selects the status directly.
	it('applies the unavailable status directly, with no duration step', async () => {
		const onSelectStatusId = jest.fn()
		const onClose = jest.fn()
		const renderer = await renderDrawer({ onSelectStatusId, onClose })
		await act(() => findRowByLabel(renderer, 'Indisponible')?.props.onPress())
		expect(allText(renderer)).not.toContain('Combien de temps ?')
		expect(onSelectStatusId).toHaveBeenCalledWith('s-un')
		expect(onClose).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})

	it('routes the out_of_service off-ramp through a destructive confirmation', async () => {
		const onConfirmOutOfService = jest.fn()
		const renderer = await renderDrawer({ onConfirmOutOfService })
		await act(() => findRowByLabel(renderer, 'Hors service')?.props.onPress())
		expect(allText(renderer)).toContain('Marquer hors service ?')
		await act(() => findRowByLabel(renderer, 'Confirmer')?.props.onPress())
		expect(onConfirmOutOfService).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})

	// While a status change is in flight, "Confirmer" shows a spinner
	// instead of going silently unresponsive on a second tap.
	it('shows a spinner on "Confirmer" while the out_of_service change is submitting', async () => {
		const renderer = await renderDrawer({ disabled: true })
		await act(() => findRowByLabel(renderer, 'Hors service')?.props.onPress())
		expect(allText(renderer)).not.toContain('Confirmer')
		const confirmButton = renderer.root
			.findAllByType(TouchableOpacity)
			.find((node) => node.props.accessibilityLabel === 'Confirmer')
		expect(confirmButton?.props.disabled).toBe(true)
		await act(() => renderer.unmount())
	})
})
