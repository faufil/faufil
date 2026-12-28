import { createI18nInstance } from '@faufil/i18n'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'

import { type AssetDetail, AssetDetailSheet } from './AssetDetailSheet'
import { Text } from './Text'

const i18n = createI18nInstance('fr')
const HERE = { lat: 45.75, lon: 4.85 }

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null
afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
})

async function renderSheet(asset: AssetDetail | null, scheme?: 'dark') {
	let renderer!: TestRenderer.ReactTestRenderer
	await act(() => {
		renderer = TestRenderer.create(
			withScheme(
				scheme,
				<I18nextProvider i18n={i18n}>
					<AssetDetailSheet visible asset={asset} selfReading={HERE} onClose={jest.fn()} />
				</I18nextProvider>,
			),
		)
	})
	activeRenderer = renderer
	return renderer
}

function allText(renderer: TestRenderer.ReactTestRenderer): string[] {
	return renderer.root.findAllByType(Text).flatMap((node) => {
		const children = node.props.children
		return typeof children === 'string' ? [children] : []
	})
}

const asset: AssetDetail = {
	name: 'Ambulance 2',
	// Explicit (non-null) label — authoritative over the code translation.
	status: { label: 'En intervention', code: 'active', color: '#16a34a' },
	crew: [
		{ userName: 'Jean Dupont', userImage: null },
		{ userName: 'Alice', userImage: null },
	],
	lastCapturedAt: new Date(Date.now() - 120_000), // 2 minutes ago
	lat: 45.75315, // ~350 m north of HERE
	lon: 4.85,
}

describe('AssetDetailSheet', () => {
	it('shows the Moyen name, its status and distance, when it was last placed, then its crew', async () => {
		const renderer = await renderSheet(asset)
		const texts = allText(renderer)

		expect(texts).toContain('Ambulance 2')
		expect(texts).toContain('En intervention · 350 m')
		expect(texts).toContain('Position il y a 2 min')
		// Crew: initials avatar + name for each member.
		expect(texts).toContain('JD') // no photo: the shared Avatar's initials
		expect(texts).toContain('Jean Dupont')
		expect(texts).toContain('A')
		expect(texts).toContain('Alice')
	})

	it('resolves a null status label to the per-locale default keyed by code', async () => {
		const renderer = await renderSheet({
			...asset,
			status: { label: null, code: 'available', color: '#16a34a' },
		})
		const texts = allText(renderer)
		expect(texts).toContain(`${i18n.t('assets.statusDefaults.available')} · 350 m`)
	})

	it('renders nothing when no asset is provided', async () => {
		const renderer = await renderSheet(null)
		expect(renderer.root.findAllByType(Text)).toHaveLength(0)
	})
})

// Only the crew rows: the map sheet around them moves with the Carte.
describe('AssetDetailSheet, dark theme', () => {
	it('paints the crew rows only in dark colors', async () => {
		const renderer = await renderSheet(asset, 'dark')
		const name = renderer.root.findAllByType(Text).find((node) => node.props.children === 'Alice')
		const row = name?.parent?.parent
		expect(row).toBeDefined()
		expect(row && lightOnlyColors(row)).toEqual([])
	})
})
