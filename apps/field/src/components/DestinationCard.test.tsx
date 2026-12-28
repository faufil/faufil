import type { NextManeuver } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import type { ComponentProps } from 'react'
import { I18nextProvider } from 'react-i18next'
import { StyleSheet } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { DestinationCard } from './DestinationCard'
import { Text } from './Text'

// Same Proxy mock as useMaxBubbleWidth.test.tsx (see its comment): the only way to set
// the system text size seen by useLargeText.
const mockUseWindowDimensions = jest.fn()
jest.mock('react-native', () => {
	const actual = jest.requireActual('react-native')
	return new Proxy(actual, {
		get(target, prop, receiver) {
			if (prop === 'useWindowDimensions') return mockUseWindowDimensions
			return Reflect.get(target, prop, receiver)
		},
	})
})

function setFontScale(fontScale: number) {
	mockUseWindowDimensions.mockReturnValue({ width: 360, height: 640, scale: 2, fontScale })
}

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

beforeEach(() => setFontScale(1))

type Props = ComponentProps<typeof DestinationCard>

function baseProps(overrides: Partial<Props> = {}): Props {
	return {
		icon: 'Package',
		poiName: 'Colis 1',
		address: '12 rue Vendôme, Lyon',
		eyebrow: 'En route',
		distanceLabel: '1,2 km',
		etaLabel: '4 min',
		navigation: null,
		onOpen: jest.fn(),
		onStartNavigation: jest.fn(),
		onStopNavigation: jest.fn(),
		...overrides,
	}
}

async function render(props: Props) {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			<I18nextProvider i18n={i18n}>
				<DestinationCard {...props} />
			</I18nextProvider>,
		)
	})
	return renderer
}

function texts(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root
		.findAllByType(Text)
		.map((node) => node.props.children)
		.filter((child): child is string => typeof child === 'string')
}

function byTestId(renderer: TestRenderer.ReactTestRenderer, testID: string) {
	// Host and composite nodes both carry the testID; the first is the touchable itself.
	return renderer.root.findAll((node) => node.props.testID === testID)[0]
}

describe('DestinationCard', () => {
	it('reads « En route · 1,2 km · 4 min » above the POI name', async () => {
		const renderer = await render(baseProps())
		expect(texts(renderer)).toEqual(
			expect.arrayContaining(['En route · 1,2 km · 4 min', 'Colis 1', 'Naviguer']),
		)
	})

	it('shows the rank of a Tournée stop in place of the icon', async () => {
		expect(byTestId(await render(baseProps()), 'destination-card-rank')).toBeUndefined()
		const renderer = await render(baseProps({ rank: 3 }))
		expect(byTestId(renderer, 'destination-card-rank')?.props.children).toBe(3)
	})

	it('shows the distance alone when the time is not known, with no gap and no « 0 min »', async () => {
		const renderer = await render(baseProps({ etaLabel: null }))
		expect(texts(renderer)).toContain('En route · 1,2 km')
		expect(texts(renderer).join(' ')).not.toMatch(/0 min|· ·|·$/)
	})

	it('opens the sheet from the text and starts navigation from « Naviguer », never both', async () => {
		const props = baseProps()
		const renderer = await render(props)

		await act(() => byTestId(renderer, 'destination-card-open').props.onPress())
		expect(props.onOpen).toHaveBeenCalledTimes(1)
		expect(props.onStartNavigation).not.toHaveBeenCalled()

		await act(() => byTestId(renderer, 'destination-card-navigate').props.onPress())
		expect(props.onStartNavigation).toHaveBeenCalledTimes(1)
		expect(props.onOpen).toHaveBeenCalledTimes(1)
	})

	it('gives a screen reader two separate buttons', async () => {
		const renderer = await render(baseProps())
		const open = byTestId(renderer, 'destination-card-open')
		const navigate = byTestId(renderer, 'destination-card-navigate')

		expect(open.props.accessibilityRole).toBe('button')
		expect(open.props.accessibilityLabel).toBe('Colis 1, En route · 1,2 km · 4 min')
		expect(navigate.props.accessibilityRole).toBe('button')
		expect(navigate.props.accessibilityLabel).toBe('Naviguer')
	})

	it('cuts a long POI name on one line and never lets « Naviguer » shrink', async () => {
		const renderer = await render(baseProps({ poiName: 'Un nom de POI très long '.repeat(6) }))
		const name = renderer.root
			.findAllByType(Text)
			.find((node) => node.props.testID === 'destination-card-name')
		expect(name?.props.numberOfLines).toBe(1)
		expect(name?.props.ellipsizeMode ?? 'tail').toBe('tail')

		const navigate = byTestId(renderer, 'destination-card-navigate')
		expect(StyleSheet.flatten(navigate.props.style).flexShrink).toBe(0)
	})

	describe('while navigating', () => {
		const maneuver = {
			step: {
				type: 1,
				instruction: '',
				name: 'Rue Vendôme',
				distanceMeters: 300,
				wayPoints: [0, 1],
			},
			distanceMeters: 120,
		} satisfies NextManeuver

		it('shows the next turn, then the POI and the time left, with « Arrêter »', async () => {
			const renderer = await render(baseProps({ navigation: { maneuver } }))
			expect(texts(renderer)).toEqual(
				expect.arrayContaining([
					'120 m',
					'Tournez à droite sur Rue Vendôme',
					'Colis 1',
					'1,2 km · 4 min',
					'Arrêter',
				]),
			)
			expect(texts(renderer)).not.toContain('Naviguer')
		})

		it('stops navigation from « Arrêter » without opening the sheet', async () => {
			const props = baseProps({ navigation: { maneuver } })
			const renderer = await render(props)

			await act(() => byTestId(renderer, 'destination-card-stop').props.onPress())
			expect(props.onStopNavigation).toHaveBeenCalledTimes(1)
			expect(props.onOpen).not.toHaveBeenCalled()
		})

		it('keeps the POI row when the route carries no turn-by-turn steps', async () => {
			const renderer = await render(baseProps({ navigation: { maneuver: null } }))
			expect(
				renderer.root.findAll((node) => node.props.testID === 'next-maneuver-banner'),
			).toHaveLength(0)
			expect(texts(renderer)).toEqual(expect.arrayContaining(['Colis 1', 'Arrêter']))
		})
	})

	describe('with the system text at 200 % (planche 28)', () => {
		function testIds(renderer: TestRenderer.ReactTestRenderer, testID: string) {
			return renderer.root.findAll((node) => node.props.testID === testID)
		}

		it('keeps the top card at the default text size', async () => {
			const renderer = await render(baseProps())
			expect(testIds(renderer, 'destination-card')).not.toHaveLength(0)
			expect(testIds(renderer, 'destination-sheet')).toHaveLength(0)
			expect(texts(renderer)).not.toContain('12 rue Vendôme, Lyon')
		})

		it('switches to a sheet with the name, the status, the address and « Naviguer »', async () => {
			setFontScale(2)
			const renderer = await render(baseProps())
			expect(testIds(renderer, 'destination-card')).toHaveLength(0)
			expect(testIds(renderer, 'destination-sheet')).not.toHaveLength(0)
			expect(texts(renderer)).toEqual([
				'Colis 1',
				'En route · 1,2 km · 4 min',
				'12 rue Vendôme, Lyon',
				'Naviguer',
			])
		})

		it('lets the name wrap instead of cutting it on one line', async () => {
			setFontScale(2)
			const renderer = await render(baseProps())
			const name = renderer.root
				.findAllByType(Text)
				.find((node) => node.props.testID === 'destination-card-name')
			expect(name?.props.numberOfLines).toBe(2)
		})

		it('keeps two separate targets, the text and the button', async () => {
			setFontScale(2)
			const props = baseProps()
			const renderer = await render(props)

			await act(() => byTestId(renderer, 'destination-card-open').props.onPress())
			await act(() => byTestId(renderer, 'destination-card-navigate').props.onPress())
			expect(props.onOpen).toHaveBeenCalledTimes(1)
			expect(props.onStartNavigation).toHaveBeenCalledTimes(1)
		})

		it('shows the next turn and « Arrêter » while navigating', async () => {
			setFontScale(2)
			const props = baseProps({
				navigation: {
					maneuver: {
						step: {
							type: 1,
							instruction: '',
							name: 'Rue Vendôme',
							distanceMeters: 300,
							wayPoints: [0, 1],
						},
						distanceMeters: 120,
					},
				},
			})
			const renderer = await render(props)
			expect(texts(renderer)).toEqual(
				expect.arrayContaining(['Tournez à droite sur Rue Vendôme', '1,2 km · 4 min', 'Arrêter']),
			)
			expect(texts(renderer)).not.toContain('Naviguer')

			await act(() => byTestId(renderer, 'destination-card-stop').props.onPress())
			expect(props.onStopNavigation).toHaveBeenCalledTimes(1)
		})
	})
})
