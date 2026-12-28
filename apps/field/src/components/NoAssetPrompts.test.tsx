import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ComponentType, createElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import TestRenderer, { act } from 'react-test-renderer'

import { lightOnlyColors, withScheme } from '../theme/dark-render.test-harness'
import { ChooseAssetProvider } from './ChooseAssetProvider'
import { NoAssetComposerNotice, NoAssetMapPrompt, NoAssetMeCard } from './NoAssetPrompts'
import { Text } from './Text'

// The Map's prompt, read from the real provider: the role and the Operation's
// « Changement de moyen en libre-service » decide between the button and a sentence.
let mockRole: string | null = 'MEMBER'
let mockSelfService = true
const mockSheet = jest.fn((_props: { visible: boolean; mode?: string }) => null)

jest.mock('../hooks/useLiveOperation', () => ({
	useLiveOperation: () => ({ data: { selfServiceAssetChangeEnabled: mockSelfService } }),
}))
jest.mock('../lib/trpc', () => ({
	useTRPC: () => ({
		operationMember: {
			myRole: {
				queryOptions: () => ({ queryKey: ['myRole'], queryFn: async () => mockRole }),
			},
		},
	}),
}))
jest.mock('./ChangeAssetSheet', () => ({
	ChangeAssetSheet: (props: { visible: boolean; mode?: string }) => mockSheet(props),
}))

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (i18n.isInitialized) return
	await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
})

let activeRenderer: TestRenderer.ReactTestRenderer | null = null

afterEach(async () => {
	if (activeRenderer) await act(() => activeRenderer?.unmount())
	activeRenderer = null
	mockRole = 'MEMBER'
	mockSelfService = true
	mockSheet.mockClear()
})

async function renderPrompt(
	noAsset = true,
	Prompt: ComponentType = NoAssetMapPrompt,
	scheme?: 'dark',
) {
	const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
	await act(() => {
		activeRenderer = TestRenderer.create(
			withScheme(
				scheme,
				createElement(
					I18nextProvider,
					{ i18n },
					createElement(
						QueryClientProvider,
						{ client: queryClient },
						<ChooseAssetProvider operationId="op-1" noAsset={noAsset}>
							<Prompt />
						</ChooseAssetProvider>,
					),
				),
			),
		)
	})
	await act(async () => new Promise((resolve) => setTimeout(resolve, 0)))
	return activeRenderer as unknown as TestRenderer.ReactTestRenderer
}

const flatTexts = (renderer: TestRenderer.ReactTestRenderer) =>
	renderer.root
		.findAllByType(Text)
		.map((node) => [node.props.children].flat().filter(Boolean).join(''))

describe('NoAssetMapPrompt', () => {
	it('opens the « Choisir un Moyen » sheet from the Map', async () => {
		const renderer = await renderPrompt()
		expect(mockSheet).toHaveBeenLastCalledWith(expect.objectContaining({ visible: false }))
		await act(async () => renderer.root.findByProps({ testID: 'choose-asset' }).props.onPress())
		expect(mockSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ visible: true, mode: 'choose' }),
		)
	})

	it('asks to see the Coordination when self-service is off', async () => {
		mockSelfService = false
		const renderer = await renderPrompt()
		expect(renderer.root.findAllByProps({ testID: 'choose-asset' })).toHaveLength(0)
		// The first sentence is in bold, nested in the line (maquette 10).
		expect(flatTexts(renderer)).toContain('Aucun Moyen affecté.')
		expect(flatTexts(renderer).some((t) => t.endsWith(' Demandez au Coordinateur.'))).toBe(true)
	})

	it('only says « Aucun Moyen affecté. » to an Observateur', async () => {
		mockRole = 'OBSERVER'
		const renderer = await renderPrompt()
		expect(renderer.root.findAllByProps({ testID: 'choose-asset' })).toHaveLength(0)
		expect(flatTexts(renderer)).toContain('Aucun Moyen affecté.')
	})

	it('shows nothing until the server has answered « no Moyen »', async () => {
		const renderer = await renderPrompt(false)
		expect(renderer.root.findAllByType(Text)).toHaveLength(0)
	})
})

// « Moi » (maquettes 02, 11) and Messages (maquettes 03, 12), same three cases.
describe.each([
	[
		'NoAssetMeCard',
		NoAssetMeCard,
		'Aucun Moyen affecté',
		'Aucun Moyen affecté. Demandez au Coordinateur de vous en affecter un.',
	],
	[
		'NoAssetComposerNotice',
		NoAssetComposerNotice,
		'Choisissez un Moyen pour écrire au Coordinateur.',
		'Pour écrire, demandez au Coordinateur de vous affecter un Moyen.',
	],
])('%s', (_name, Prompt, chooseText, askCoordoText) => {
	it('opens the sheet from its « Choisir un Moyen » button', async () => {
		const renderer = await renderPrompt(true, Prompt)
		expect(flatTexts(renderer)).toContain(chooseText)
		await act(async () => renderer.root.findByProps({ testID: 'choose-asset' }).props.onPress())
		expect(mockSheet).toHaveBeenLastCalledWith(
			expect.objectContaining({ visible: true, mode: 'choose' }),
		)
	})

	it('asks to see the Coordination, with no button, when self-service is off', async () => {
		mockSelfService = false
		const renderer = await renderPrompt(true, Prompt)
		expect(flatTexts(renderer)).toContain(askCoordoText)
		expect(renderer.root.findAllByProps({ testID: 'choose-asset' })).toHaveLength(0)
	})

	it('only says « Aucun Moyen affecté. » to an Observateur', async () => {
		mockRole = 'OBSERVER'
		const renderer = await renderPrompt(true, Prompt)
		expect(flatTexts(renderer)).toContain('Aucun Moyen affecté.')
		expect(renderer.root.findAllByProps({ testID: 'choose-asset' })).toHaveLength(0)
	})
})

describe('« no Moyen » prompts, dark theme', () => {
	it.each([
		['NoAssetMapPrompt', NoAssetMapPrompt],
		['NoAssetMeCard', NoAssetMeCard],
		['NoAssetComposerNotice', NoAssetComposerNotice],
	])('%s paints only dark colors, with or without its button', async (_name, Prompt) => {
		expect(lightOnlyColors((await renderPrompt(true, Prompt, 'dark')).root)).toEqual([])
		mockSelfService = false
		expect(lightOnlyColors((await renderPrompt(true, Prompt, 'dark')).root)).toEqual([])
	})
})
