import { createI18nInstance } from '@faufil/i18n'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Text, TouchableOpacity } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { StatusHeroCard } from './StatusHeroCard'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

function withI18n(children: ReactNode) {
	return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>
}

function findButtonByText(renderer: TestRenderer.ReactTestRenderer, text: string) {
	return renderer.root
		.findAllByType(TouchableOpacity)
		.find((node) => node.findAllByType(Text).some((t) => t.props.children === text))
}

function flattenText(node: TestRenderer.ReactTestInstance | string): string {
	if (typeof node === 'string') return node
	return node.children.map(flattenText).join('')
}

const base = {
	label: 'Indisponible',
	color: '#9ca3af',
	description: 'Pause · position coupée',
	onOpenDrawer: jest.fn(),
	onResume: jest.fn(),
	onSetAvailable: jest.fn(),
}

describe('StatusHeroCard', () => {
	it('offers a Reprendre action for the paused (unavailable) state and fires onResume', async () => {
		const onResume = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(<StatusHeroCard {...base} code="unavailable" onResume={onResume} />),
			)
		})
		const button = findButtonByText(renderer, 'Reprendre')
		expect(button).toBeDefined()
		await act(() => button?.props.onPress())
		expect(onResume).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})

	it('offers "Remettre disponible" for out_of_service and fires onSetAvailable', async () => {
		const onSetAvailable = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<StatusHeroCard
						{...base}
						label="Hors service"
						description="Moyen inutilisable"
						code="out_of_service"
						onSetAvailable={onSetAvailable}
					/>,
				),
			)
		})
		const button = findButtonByText(renderer, 'Remettre disponible')
		expect(button).toBeDefined()
		await act(() => button?.props.onPress())
		expect(onSetAvailable).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})

	it('has no inline off-ramp button for a plain status, and taps through to the drawer', async () => {
		const onOpenDrawer = jest.fn()
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<StatusHeroCard
						{...base}
						label="Disponible"
						description="Libre"
						code="available"
						onOpenDrawer={onOpenDrawer}
					/>,
				),
			)
		})
		expect(findButtonByText(renderer, 'Reprendre')).toBeUndefined()
		expect(findButtonByText(renderer, 'Remettre disponible')).toBeUndefined()

		// « Changer », a pill at the end of the block, which is the button.
		const heroRow = findButtonByText(renderer, 'Changer')
		expect(heroRow).toBeDefined()
		await act(() => heroRow?.props.onPress())
		expect(onOpenDrawer).toHaveBeenCalledTimes(1)
		await act(() => renderer.unmount())
	})

	// Maquette 03: no « Changer » while paused, the body under the status, one way back.
	it('replaces « Changer » with the body and a single « Reprendre » while paused', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(
					<StatusHeroCard
						{...base}
						code="unavailable"
						description="La Coordo ne reçoit plus votre position."
					/>,
				),
			)
		})
		const texts = renderer.root.findAllByType(Text).map((node) => flattenText(node))
		expect(texts).toContain('La Coordo ne reçoit plus votre position.')
		expect(texts.filter((text) => text === 'Reprendre')).toHaveLength(1)
		expect(texts).not.toContain('Changer')
		await act(() => renderer.unmount())
	})

	// No description line when a destination is shown below the card.
	it('writes no description line when given none', async () => {
		let renderer!: TestRenderer.ReactTestRenderer
		await act(() => {
			renderer = TestRenderer.create(
				withI18n(<StatusHeroCard {...base} label="En route" code="en_route" description="" />),
			)
		})
		const texts = renderer.root.findAllByType(Text).map((node) => flattenText(node))
		expect(texts).toEqual(['En route', 'Changer'])
		await act(() => renderer.unmount())
	})
})
