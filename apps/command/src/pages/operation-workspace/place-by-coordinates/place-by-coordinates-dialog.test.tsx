import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mutate = vi.fn()
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))
// MapLibre needs WebGL: the point it would show is checked through the props instead.
const preview = vi.fn()
vi.mock('./coordinate-preview-map', () => ({
	CoordinatePreviewMap: (props: unknown) => {
		preview(props)
		return null
	},
}))

const { I18nextProvider } = await import('react-i18next')
const { PlaceByCoordinatesDialog } = await import('./place-by-coordinates-dialog')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => {
	mutate.mockClear()
	preview.mockClear()
})

const UTM = '31T 691763 4956824'

function renderDialog(mapPosition?: { lat: number; lon: number; capturedAt: Date }) {
	render(
		<I18nextProvider i18n={i18n}>
			<PlaceByCoordinatesDialog
				operationId="operation"
				asset={{ id: 'asset', name: 'Patrouille Valcroissant', mapPosition }}
				onClose={vi.fn()}
			/>
		</I18nextProvider>,
	)
}

const submit = () => screen.getByRole('button', { name: 'Placer le Moyen' }) as HTMLButtonElement

// Screens 10 and 10-bis: a position typed in any format, checked before it is sent.
describe('PlaceByCoordinatesDialog', () => {
	it('says which format it read, shows the point, and places the Moyen', async () => {
		renderDialog()
		expect(submit().disabled).toBe(true)
		await userEvent.type(screen.getByLabelText('Coordonnées'), UTM)
		expect(screen.getByText(/^UTM reconnu : 44\.739\d+, 5\.422\d+$/)).toBeTruthy()
		expect(preview).toHaveBeenLastCalledWith(
			expect.objectContaining({ point: expect.objectContaining({ format: 'utm' }) }),
		)
		await userEvent.selectOptions(screen.getByLabelText('Reçue par'), 'sms')
		await userEvent.click(submit())
		expect(mutate).toHaveBeenCalledWith({
			operationId: 'operation',
			assetId: 'asset',
			lat: expect.closeTo(44.73912, 4),
			lon: expect.closeTo(5.4221, 4),
			capturedAt: expect.any(Date),
			source: 'sms',
		})
	})

	it('says when it cannot read the text, and sends nothing', async () => {
		renderDialog()
		await userEvent.type(screen.getByLabelText('Coordonnées'), 'près du refuge')
		expect(screen.getByText('Format non reconnu')).toBeTruthy()
		expect(submit().disabled).toBe(true)
	})

	it('asks which reading is meant when the text reads two ways', async () => {
		renderDialog()
		await userEvent.type(screen.getByLabelText('Coordonnées'), '31 691763 4956824')
		const choices = screen.getAllByRole('radio')
		expect(choices).toHaveLength(2)
		expect(choices.some((choice) => (choice as HTMLInputElement).checked)).toBe(false)
		expect(submit().disabled).toBe(true)
		await userEvent.click(choices[1] as HTMLElement)
		expect((choices[1] as HTMLInputElement).checked).toBe(true)
		expect(submit().disabled).toBe(false)
	})

	it('gives the distance from the position on the map', async () => {
		renderDialog({ lat: 44.73, lon: 5.4221, capturedAt: new Date(Date.now() - 3_600_000) })
		await userEvent.type(screen.getByLabelText('Coordonnées'), UTM)
		expect(screen.getByText(/de sa dernière position/)).toBeTruthy()
		expect(screen.queryByText(/le Moyen ne bougera pas/)).toBeNull()
	})

	it('warns that an older position than the map’s goes to the Journal only', async () => {
		renderDialog({ lat: 44.73, lon: 5.4221, capturedAt: new Date(Date.now() + 60_000) })
		await userEvent.type(screen.getByLabelText('Coordonnées'), UTM)
		expect(screen.getByText(/le Moyen ne bougera pas, la position ira au Journal/)).toBeTruthy()
		expect(submit().disabled).toBe(false)
	})
})
