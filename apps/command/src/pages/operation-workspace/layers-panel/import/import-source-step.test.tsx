import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const inspectAddress = vi.fn()
vi.mock('@/lib/layer-import-api', () => ({
	inspectAddress: (...args: unknown[]) => inspectAddress(...args),
}))

const { I18nextProvider } = await import('react-i18next')
const { ImportSourceStep } = await import('./import-source-step')

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	inspectAddress.mockReset()
})

function renderStep(onAddress = vi.fn()) {
	render(
		<I18nextProvider i18n={i18n}>
			<ImportSourceStep
				operationId="op"
				fileInputRef={createRef<HTMLInputElement>()}
				initialAddress={null}
				busy={false}
				onFile={vi.fn()}
				onAddress={onAddress}
			/>
		</I18nextProvider>,
	)
	return onAddress
}

async function pasteAddress(address: string) {
	const field = screen.getByLabelText("Adresse d'une source")
	await userEvent.click(field)
	await userEvent.paste(address)
	await userEvent.tab()
}

// Pasting an address sets the format and lists the layers of a WFS.
describe('ImportSourceStep address inspection', () => {
	it('sets the format and offers the layers of a WFS, with title then name', async () => {
		inspectAddress.mockResolvedValue({
			format: 'wfs',
			layers: [
				{ name: 'PRS_FR', title: 'Points de Rencontre des Secours' },
				{ name: 'FOR_PUBL_FR', title: 'Forêts publiques' },
			],
			outputFormats: ['GML2'],
		})
		const onAddress = renderStep()
		await pasteAddress('http://ws.example/WFS/105/ONF')

		expect(inspectAddress).toHaveBeenCalledTimes(1)
		expect(inspectAddress).toHaveBeenCalledWith('op', 'http://ws.example/WFS/105/ONF')
		expect((screen.getByLabelText('Format') as HTMLSelectElement).value).toBe('wfs')
		expect(await screen.findByText('Points de Rencontre des Secours')).toBeTruthy()
		expect(screen.getByText('PRS_FR')).toBeTruthy()
		expect(screen.queryByText(/typeName/)).toBeNull()

		// The list filters on the title or on the name.
		await userEvent.type(screen.getByLabelText('Couche'), 'forêts')
		expect(screen.queryByText('Points de Rencontre des Secours')).toBeNull()

		await userEvent.click(screen.getByText('Forêts publiques'))
		await userEvent.click(screen.getByRole('button', { name: 'Lire cette adresse' }))
		expect(onAddress).toHaveBeenCalledWith({
			url: 'http://ws.example/WFS/105/ONF',
			format: 'wfs',
			typeName: 'FOR_PUBL_FR',
		})
	})

	it('picks the only layer by itself', async () => {
		inspectAddress.mockResolvedValue({
			format: 'wfs',
			layers: [{ name: 'only', title: 'The only one' }],
			outputFormats: [],
		})
		const onAddress = renderStep()
		await pasteAddress('http://ws.example/wfs')
		await screen.findByText('The only one')
		await userEvent.click(screen.getByRole('button', { name: 'Lire cette adresse' }))
		expect(onAddress).toHaveBeenCalledWith(expect.objectContaining({ typeName: 'only' }))
	})

	it('sets another format without a list of layers', async () => {
		inspectAddress.mockResolvedValue({ format: 'arcgis', layers: [], outputFormats: [] })
		renderStep()
		await pasteAddress('https://x.test/rest/S/FeatureServer/0')
		await screen.findByDisplayValue('https://x.test/rest/S/FeatureServer/0')
		expect((screen.getByLabelText('Format') as HTMLSelectElement).value).toBe('arcgis')
	})

	it('keeps a free entry when the inspection fails', async () => {
		inspectAddress.mockRejectedValue(new Error('down'))
		const onAddress = renderStep()
		await pasteAddress('https://x.test/wfs')
		await userEvent.selectOptions(screen.getByLabelText('Format'), 'wfs')
		await userEvent.type(screen.getByLabelText('Couche'), 'ma_couche')
		await userEvent.click(screen.getByRole('button', { name: 'Lire cette adresse' }))
		expect(onAddress).toHaveBeenCalledWith({
			url: 'https://x.test/wfs',
			format: 'wfs',
			typeName: 'ma_couche',
		})
	})

	it('does not inspect the same address twice', async () => {
		inspectAddress.mockResolvedValue({ format: null, layers: [], outputFormats: [] })
		renderStep()
		await pasteAddress('https://x.test/a')
		await userEvent.click(screen.getByLabelText("Adresse d'une source"))
		await userEvent.tab()
		expect(inspectAddress).toHaveBeenCalledTimes(1)
	})
})
