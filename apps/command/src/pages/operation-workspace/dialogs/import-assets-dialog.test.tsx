import { ASSET_IMPORT_MAX_ROWS } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Importer des moyens » from a CSV, read for real by lib/spreadsheet-import: the
// file is read, columns are chosen, a refused row is not sent, the row limit stops the
// import, and the ticked rows reach assetCopy.createMany.
const ORG = '00000000-0000-4000-8000-000000000001'
const VSAV = '00000000-0000-4000-8000-0000000000e1'
const DRONE = '00000000-0000-4000-8000-0000000000e2'
const OPERATION = '00000000-0000-4000-8000-0000000000f1'

const createMany = vi.fn(async (input: { rows: unknown[] }) => ({ imported: input.rows.length }))
const toastSuccess = vi.fn()
vi.mock('sonner', () => ({ toast: { success: (m: string) => toastSuccess(m), error: vi.fn() } }))
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		assetType: {
			list: {
				queryOptions: () => ({
					queryKey: ['assetType.list'],
					queryFn: async () => [
						{ id: VSAV, name: 'VSAV' },
						{ id: DRONE, name: 'Drone' },
					],
				}),
			},
		},
		asset: {
			list: {
				queryOptions: () => ({
					queryKey: ['asset.list'],
					queryFn: async () => [{ name: 'Quad 1', organizationId: ORG }],
				}),
				queryKey: () => ['asset.list'],
			},
		},
		team: { list: { queryKey: () => ['team.list'] } },
		assetCopy: {
			createMany: {
				mutationOptions: (o: object) => ({
					...o,
					mutationFn: (input: { rows: unknown[] }) => createMany(input),
				}),
			},
			pathKey: () => ['assetCopy'],
		},
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { ImportAssetsDialog } = await import('./import-assets-dialog')
const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

beforeEach(() => {
	createMany.mockClear()
	toastSuccess.mockClear()
})

function renderWithFile(csv: string, fileName = 'moyens.csv') {
	const onClose = vi.fn()
	render(
		<QueryClientProvider client={new QueryClient()}>
			<I18nextProvider i18n={i18n}>
				<ImportAssetsDialog
					operationId={OPERATION}
					organizations={[{ id: ORG, name: 'Secours du Val' }]}
					onClose={onClose}
				/>
			</I18nextProvider>
		</QueryClientProvider>,
	)
	fireEvent.change(screen.getByLabelText('Choisir un fichier'), {
		target: { files: [new File([csv], fileName, { type: 'text/csv' })] },
	})
	return onClose
}

const lineOf = (line: number) =>
	screen.getByText(`Ligne ${line}`).closest('label') as HTMLLabelElement
const importButton = (count: number) =>
	screen.getByRole('button', { name: `Importer ${count} moyen${count > 1 ? 's' : ''}` })

const FILE = [
	'Nom;Type;Équipe',
	'VSAV 1;VSAV;Nord',
	'Drone 1;drone;',
	';VSAV;',
	'Quad 1;VSAV;',
].join('\n')

describe('ImportAssetsDialog', () => {
	it('reads the file and recognises the columns from their titles', async () => {
		renderWithFile(FILE)

		expect(await screen.findByText('VSAV 1')).toBeTruthy()
		expect((screen.getByLabelText('Nom') as HTMLSelectElement).value).toBe('0')
		expect((screen.getByLabelText('Type') as HTMLSelectElement).value).toBe('1')
		expect((screen.getByLabelText('Équipe') as HTMLSelectElement).value).toBe('2')
		expect(within(lineOf(4)).getByText('Nom vide')).toBeTruthy()
		expect(within(lineOf(5)).getByText('Déjà présent')).toBeTruthy()
		expect(importButton(2)).toBeTruthy()
	})

	it('creates the ticked Moyens, says how many, and closes', async () => {
		const onClose = renderWithFile(FILE)
		fireEvent.click(await screen.findByRole('button', { name: 'Importer 2 moyens' }))

		await waitFor(() => expect(onClose).toHaveBeenCalled())
		expect(createMany).toHaveBeenCalledWith({
			operationId: OPERATION,
			organizationId: ORG,
			rows: [
				{ name: 'VSAV 1', assetTypeId: VSAV, teamName: 'Nord' },
				{ name: 'Drone 1', assetTypeId: DRONE, teamName: null },
			],
		})
		expect(toastSuccess).toHaveBeenCalledWith('2 moyens importés, 2 lignes ignorées.')
	})

	it('a refused row cannot be ticked, an unticked row is not sent', async () => {
		renderWithFile(FILE)
		await screen.findByText('VSAV 1')

		expect(within(lineOf(4)).getByRole('checkbox')).toHaveProperty('disabled', true)
		fireEvent.click(within(lineOf(3)).getByRole('checkbox'))
		fireEvent.click(importButton(1))

		await waitFor(() => expect(createMany).toHaveBeenCalled())
		expect(createMany.mock.calls[0]?.[0].rows).toEqual([
			{ name: 'VSAV 1', assetTypeId: VSAV, teamName: 'Nord' },
		])
	})

	it('follows the columns chosen by hand, and asks for the Type when there is no Type column', async () => {
		renderWithFile(['Secteur;Code radio', 'Nord;Alpha 1', 'Sud;Alpha 2'].join('\n'))
		await screen.findByText('Nord')

		fireEvent.change(screen.getByLabelText('Nom'), { target: { value: '1' } })
		expect(screen.getByText('Alpha 1')).toBeTruthy()
		expect(within(lineOf(2)).getByText('Type à choisir')).toBeTruthy()
		expect(importButton(0)).toHaveProperty('disabled', true)

		fireEvent.change(screen.getByLabelText('Type des moyens'), { target: { value: DRONE } })
		fireEvent.change(screen.getByLabelText('Équipe'), { target: { value: '0' } })
		fireEvent.click(importButton(2))

		await waitFor(() => expect(createMany).toHaveBeenCalled())
		expect(createMany.mock.calls[0]?.[0].rows).toEqual([
			{ name: 'Alpha 1', assetTypeId: DRONE, teamName: 'Nord' },
			{ name: 'Alpha 2', assetTypeId: DRONE, teamName: 'Sud' },
		])
	})

	it(`refuses a file over ${ASSET_IMPORT_MAX_ROWS} rows and imports nothing`, async () => {
		const rows = Array.from({ length: ASSET_IMPORT_MAX_ROWS + 1 }, (_, i) => `VSAV ${i};VSAV`)
		renderWithFile(['Nom;Type', ...rows].join('\n'))

		expect((await screen.findByRole('alert')).textContent).toBe(
			`Fichier trop grand, ${ASSET_IMPORT_MAX_ROWS} lignes maximum.`,
		)
		expect(importButton(0)).toHaveProperty('disabled', true)
	})

	it(`stops at ${ASSET_IMPORT_MAX_ROWS} Moyens when the title row is counted as data`, async () => {
		const rows = Array.from({ length: ASSET_IMPORT_MAX_ROWS }, (_, i) => `VSAV ${i};VSAV`)
		renderWithFile(['Nom;Type', ...rows].join('\n'))
		await waitFor(() => expect(importButton(ASSET_IMPORT_MAX_ROWS)).toBeTruthy())

		fireEvent.click(screen.getByLabelText('La première ligne contient les titres'))

		expect((await screen.findByRole('alert')).textContent).toBe(
			`Fichier trop grand, ${ASSET_IMPORT_MAX_ROWS} lignes maximum.`,
		)
		expect(importButton(0)).toHaveProperty('disabled', true)
	})

	it('refuses a file that is neither .xlsx nor .csv', async () => {
		renderWithFile('%PDF-1.7', 'moyens.pdf')

		expect((await screen.findByRole('alert')).textContent).toBe(
			'Choisissez un fichier .xlsx ou .csv.',
		)
		expect(importButton(0)).toHaveProperty('disabled', true)
	})
})
