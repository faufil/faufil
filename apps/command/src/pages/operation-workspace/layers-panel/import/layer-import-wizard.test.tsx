import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const summarizeFile = vi.fn()
vi.mock('@/lib/layer-import-api', () => ({
	LayerImportApiError: class extends Error {},
	commitImport: vi.fn(),
	summarizeUrl: vi.fn(),
	summarizeFile: (...args: unknown[]) => summarizeFile(...args),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		layer: { tree: { queryOptions: () => ({ queryKey: ['tree'], queryFn: () => null }) } },
	}),
}))
vi.mock('../use-layer-mutations', () => ({ useLayerMutations: () => ({ update: {} }) }))
vi.mock('../../import-wizard-dialog', () => ({ ImportWizardDialog: () => null }))

const { I18nextProvider } = await import('react-i18next')
const { LayerImportWizard } = await import('./layer-import-wizard')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

function renderWizard(props: { onOpenChange?: () => void; onImage?: (file: File) => void } = {}) {
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<LayerImportWizard
					open
					onOpenChange={props.onOpenChange ?? vi.fn()}
					operationId="op"
					perimeter={null}
					poiTypes={[]}
					zoneTypes={[]}
					onImage={props.onImage ?? vi.fn()}
				/>
			</I18nextProvider>
		</QueryClientProvider>,
	)
}

describe('LayerImportWizard', () => {
	it('hands a PNG over to placing it on the map, and closes', async () => {
		summarizeFile.mockClear()
		const onImage = vi.fn()
		const onOpenChange = vi.fn()
		renderWizard({ onImage, onOpenChange })
		const png = new File(['png'], 'plan.png', { type: 'image/png' })
		await userEvent.upload(screen.getByTestId('layer-import-file'), png)
		expect(onImage).toHaveBeenCalledWith(png)
		expect(onOpenChange).toHaveBeenCalledWith(false)
		expect(summarizeFile).not.toHaveBeenCalled()
	})

	it('ignores the answer of a reading that was closed', async () => {
		let fail: (error: Error) => void = () => {}
		summarizeFile.mockReturnValue(
			new Promise((_resolve, reject) => {
				fail = reject
			}),
		)
		renderWizard()

		await userEvent.upload(screen.getByTestId('layer-import-file'), new File(['{}'], 'a.geojson'))
		await userEvent.keyboard('{Escape}')
		await act(async () => fail(new Error('late')))

		// Still on the first step, with no error pane from the closed session.
		expect(screen.getByTestId('layer-import-file')).toBeTruthy()
	})
})
