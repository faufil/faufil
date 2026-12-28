import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// A dispatch from the banner must say what happened.
type Dispatch = { assetId: string; targetAssetId: string }
let assignOptions: {
	onSuccess?: (data: unknown, variables: Dispatch) => unknown
	onError?: (error: Error, variables: Dispatch) => unknown
} = {}
const toastSuccess = vi.fn()
const toastError = vi.fn()

vi.mock('sonner', () => ({ toast: { success: toastSuccess, error: toastError } }))
vi.mock('@tanstack/react-query', () => ({
	useMutation: (options: typeof assignOptions) => {
		assignOptions = options
		return { mutate: vi.fn(), isPending: false }
	},
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/hooks/use-dispatch-choices', () => ({
	useDispatchOptions: (_: string, target: string, assets: { id: string; name: string }[]) =>
		assets.filter((a) => a.id !== target).map((a) => ({ id: a.id, label: a.name })),
}))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		poiAssignment: {
			assign: { mutationOptions: (options: object) => options },
			listActive: { queryKey: () => ['listActive'] },
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { AlertDispatchSelect } = await import('./alert-dispatch-select')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const DISPATCH = { assetId: 'bravo', targetAssetId: 'alpha' }
const onDispatched = vi.fn()

beforeEach(() => {
	vi.clearAllMocks()
	render(
		<I18nextProvider i18n={i18n}>
			<AlertDispatchSelect
				operationId="op-1"
				targetAssetId="alpha"
				assets={[
					{ id: 'alpha', name: 'Alpha 1' },
					{ id: 'bravo', name: 'Bravo 2' },
				]}
				onDispatched={onDispatched}
			/>
		</I18nextProvider>,
	)
})

describe('AlertDispatchSelect', () => {
	it('names both Moyens once the dispatch is accepted', () => {
		assignOptions.onSuccess?.({}, DISPATCH)
		expect(toastSuccess).toHaveBeenCalledWith('Bravo 2 est dépêché vers Alpha 1.')
		expect(onDispatched).toHaveBeenCalled()
	})

	it('says why the server refused it', () => {
		assignOptions.onError?.(new Error('Asset unavailable'), DISPATCH)
		expect(toastError).toHaveBeenCalledWith(
			"Bravo 2 n'a pas pu être dépêché vers Alpha 1 : Asset unavailable",
		)
		expect(onDispatched).not.toHaveBeenCalled()
	})

	it('has its own background, whatever the severity of the row behind it', () => {
		expect(screen.getByLabelText('Dépêcher un Moyen').className).toContain('bg-background')
	})
})
