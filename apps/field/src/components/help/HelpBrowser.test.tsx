import { createI18nInstance } from '@faufil/i18n'
import { createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { AccessibilityInfo, Linking, Text, TextInput } from 'react-native'
import * as ReactNative from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'

import { __resetLiaisonForTests, recordTransport } from '../../lib/liaison-store'
import { installFakeBackHandler } from '../../test-utils/fake-back-handler'
import { HelpBrowser } from './HelpBrowser'

jest.mock(
	'react-native-safe-area-context',
	() => require('react-native-safe-area-context/jest/mock').default,
)

// The embedded help of the App Terrain: readable and searchable with no network.

const instances = { fr: createI18nInstance('fr'), en: createI18nInstance('en') }

beforeAll(async () => {
	for (const i18n of Object.values(instances)) {
		if (!i18n.isInitialized) {
			await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
		}
	}
})

afterEach(() => {
	__resetLiaisonForTests()
	jest.restoreAllMocks()
})

async function render(language: 'fr' | 'en' = 'fr', onClose = jest.fn(), origin = 'more') {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(async () => {
		renderer = TestRenderer.create(
			createElement(
				I18nextProvider,
				{ i18n: instances[language] },
				createElement(HelpBrowser, { origin: origin as 'more' | 'login', onClose }),
			),
		)
	})
	return renderer
}

const texts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root.findAllByType(Text).map((node) => flatten(node.props.children))

function flatten(children: unknown): string {
	if (typeof children === 'string' || typeof children === 'number') return String(children)
	if (Array.isArray(children)) return children.map(flatten).join('')
	if (children && typeof children === 'object' && 'props' in children) {
		return flatten((children as { props: { children?: unknown } }).props.children)
	}
	return ''
}

const headers = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root
		.findAllByType(Text)
		.filter((node) => node.props.accessibilityRole === 'header')
		.map((node) => flatten(node.props.children))

async function press(renderer: TestRenderer.ReactTestRenderer, label: string) {
	const target = renderer.root.find(
		(node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
	)
	await act(async () => target.props.onPress())
}

async function type(renderer: TestRenderer.ReactTestRenderer, text: string) {
	await act(async () => renderer.root.findByType(TextInput).props.onChangeText(text))
}

describe('HelpBrowser', () => {
	it('lists the rubrics from the Plus tab, Sécurité first and Démarrer last', async () => {
		const renderer = await render()
		expect(headers(renderer)).toEqual([
			'Aide',
			'Sécurité',
			'Carte',
			'Équipe',
			'Coordination',
			'Après l’Opération',
			'Démarrer',
		])
	})

	it('puts « Démarrer » first from the login screen, with no account', async () => {
		const renderer = await render('fr', jest.fn(), 'login')
		expect(headers(renderer).slice(0, 3)).toEqual(['Aide', 'Démarrer', 'Sécurité'])
	})

	it('opens a page with its sections and « Voir aussi », and Back returns home', async () => {
		const renderer = await render()
		await press(renderer, 'SOS')
		expect(headers(renderer)).toEqual([
			'Aide',
			'SOS',
			'À quoi ça sert',
			'Côté terrain',
			'Envoyer un SOS',
			'Lever son SOS',
			'Sans réseau',
			'Limites et problèmes fréquents',
			'Voir aussi',
		])
		await press(renderer, 'Retour')
		expect(headers(renderer)).toContain('Sécurité')
	})

	// Jest runs as iOS, where the count is announced rather than read from a live region.
	it('searches without accents and shows the sentence with them', async () => {
		const renderer = await render()
		await type(renderer, 'telechargez')
		const sentence = texts(renderer).find((text) => /téléchargez/i.test(text))
		expect(sentence).toBeDefined()
	})

	it('announces the count, opens a result, and Back keeps the query', async () => {
		const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
		const renderer = await render()
		await type(renderer, 'batterie')
		const count = texts(renderer).find((text) => /^\d+ résultats?$/.test(text))
		expect(count).toBeDefined()
		expect(announce).toHaveBeenCalledWith(count)

		// A result is the one button with no label of its own: it reads its title and sentence.
		const [result] = renderer.root.findAll(
			(node) =>
				node.props.accessibilityRole === 'button' &&
				node.props.accessibilityLabel === undefined &&
				typeof node.props.onPress === 'function',
		)
		await act(async () => result.props.onPress())
		expect(renderer.root.findAllByType(TextInput)).toHaveLength(0)

		await press(renderer, 'Retour')
		expect(renderer.root.findByType(TextInput).props.value).toBe('batterie')
	})

	it('offers Dépannage when nothing matches', async () => {
		const renderer = await render()
		await type(renderer, 'zzzz')
		expect(texts(renderer)).toContain('Aucun résultat')
		await act(async () =>
			renderer.root
				.find(
					(node) => flatten(node.props.children).includes('Ouvrir Dépannage') && node.props.onPress,
				)
				.props.onPress(),
		)
		expect(headers(renderer)[1]).toBe('Dépannage')
	})

	it('opens an embedded page in the app and any other link in the browser', async () => {
		const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		const renderer = await render()
		await press(renderer, 'Se connecter')
		const links = renderer.root.findAll(
			(node) => node.props.accessibilityRole === 'link' && typeof node.props.onPress === 'function',
		)
		const external = links.find((node) => node.props.accessibilityHint === 'Ouvre le navigateur')
		await act(async () => external?.props.onPress())
		expect(openURL).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/docs\.faufil\.org\//))

		const internal = links.find((node) => node.props.accessibilityHint === undefined)
		await act(async () => internal?.props.onPress())
		expect(headers(renderer)[1]).toBe('Inviter')
		expect(openURL).toHaveBeenCalledTimes(1)
	})

	it('greys « Voir la doc en ligne » with no network, and opens the site in English', async () => {
		recordTransport(false)
		const offline = await render()
		const button = offline.root.findByProps({ testID: 'help-online-docs' })
		expect(button.props.disabled).toBe(true)
		expect(texts(offline)).toContain('Réseau nécessaire')
		__resetLiaisonForTests()

		const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
		const english = await render('en')
		expect(headers(english)[1]).toBe('Safety')
		await act(async () => english.root.findByProps({ testID: 'help-online-docs' }).props.onPress())
		expect(openURL).toHaveBeenCalledWith('https://docs.faufil.org/en/app-terrain')
	})

	it('goes back one step on Android back, then closes', async () => {
		const { pressBack } = installFakeBackHandler()
		const onClose = jest.fn()
		const renderer = await render('fr', onClose)
		await press(renderer, 'SOS')
		await press(renderer, 'Partir en solo')
		await act(async () => void pressBack())
		expect(headers(renderer)[1]).toBe('SOS')
		await act(async () => void pressBack())
		await act(async () => void pressBack())
		expect(onClose).toHaveBeenCalledTimes(1)
	})

	it('puts the three Sécurité tiles in one column at a large text size', async () => {
		jest
			.spyOn(ReactNative, 'useWindowDimensions')
			.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 2 })
		const renderer = await render()
		const tiles = renderer.root.findByProps({ testID: 'help-tiles' })
		expect(JSON.stringify(tiles.props.style)).toContain('"flexDirection":"column"')
	})
})
