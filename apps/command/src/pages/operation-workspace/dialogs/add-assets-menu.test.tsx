import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { ASSET_COPY_MAX } from '@faufil/domain'

// « Ajouter plusieurs moyens ». Queries and the mutation are stubbed: what
// is locked here is the menu's state, the ticks (« Déjà présent » unticked) and the call
// made. The file is a real CSV read by the real parser.
const NORTH = '00000000-0000-4000-8000-000000000001'
let sources: { id: string; name: string; date: string; assetCount: number }[] = []
type Preview = typeof PREVIEW
const PREVIEW = {
	teams: [{ id: NORTH, name: 'Nord' }],
	assets: [
		{ id: 'a1', name: 'VSAV 1', teamId: NORTH, typeName: 'VSAV', typeIcon: 'Truck' },
		{ id: 'a2', name: 'VSAV 2', teamId: NORTH, typeName: 'VSAV', typeIcon: 'Truck' },
		{ id: 'a3', name: 'Drone', teamId: null, typeName: 'Drone', typeIcon: 'Drone' },
	].map((asset, index) => ({ ...asset, typeProfile: 'vehicle', alreadyPresent: index === 1 })),
}
// Preview per source Operation; a missing entry is a preview still loading.
let previews: Record<string, Preview> = {}
const mutate = vi.fn()
const VSAV_TYPE = '33333333-3333-4333-8333-333333333333'
const DRONE_TYPE = '44444444-4444-4444-8444-444444444444'
const assetTypes = [
	{ id: VSAV_TYPE, name: 'VSAV' },
	{ id: DRONE_TYPE, name: 'Drone léger' },
]
let assets: { name: string; organizationId: string }[] = []

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { __name: string; input: { sourceOperationId?: string } }) => ({
		data:
			options.__name === 'sources'
				? sources
				: options.__name === 'preview'
					? previews[options.input.sourceOperationId ?? '']
					: options.__name === 'assetTypeList'
						? assetTypes
						: options.__name === 'assetList'
							? assets
							: undefined,
	}),
	useMutation: () => ({ mutate, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))

function procedure(name: string) {
	return {
		queryKey: () => [name],
		queryOptions: (input: unknown) => ({ __name: name, input }),
		mutationOptions: () => ({ __name: name }),
	}
}
vi.mock('@/lib/trpc', () => ({
	useTRPC: () => ({
		asset: { list: procedure('assetList') },
		team: { list: procedure('teamList') },
		assetType: { list: procedure('assetTypeList') },
		assetCopy: {
			pathKey: () => ['assetCopy'],
			sources: procedure('sources'),
			preview: procedure('preview'),
			copy: procedure('copy'),
			createMany: procedure('createMany'),
		},
	}),
}))

const OPERATION_ID = '11111111-1111-1111-1111-111111111111'
const ORG = { id: '22222222-2222-2222-2222-222222222222', name: 'Secours du Val' }
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// Menus open on pointer events jsdom doesn't fire: render their items inline.
vi.mock('@/components/ui/dropdown-menu', () => {
	const Pass = ({ children }: { children?: ReactNode }) => <div>{children}</div>
	const Item = (props: { children?: ReactNode; disabled?: boolean; onSelect?: () => void }) => (
		<button type="button" disabled={props.disabled} onClick={props.onSelect}>
			{props.children}
		</button>
	)
	return {
		DropdownMenu: Pass,
		DropdownMenuTrigger: Pass,
		DropdownMenuContent: Pass,
		DropdownMenuItem: Item,
	}
})
vi.mock('../workspace-context', () => ({
	useOperationWorkspace: () => ({
		operationId: OPERATION_ID,
		organizations: [ORG],
		myMembership: { role: 'EDITOR', organizationId: ORG.id },
	}),
}))

const { I18nextProvider } = await import('react-i18next')
const { AddAssetsMenu } = await import('./add-assets-menu')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})
beforeEach(() => {
	mutate.mockClear()
	previews = { 'op-1': PREVIEW }
	assets = []
})

function renderButton() {
	render(
		<I18nextProvider i18n={i18n}>
			<AddAssetsMenu />
		</I18nextProvider>,
	)
}

const openReuse = () =>
	fireEvent.click(screen.getByRole('button', { name: 'Depuis une opération' }))

describe('AddAssetsMenu, from an operation', () => {
	it('says so when there is no previous Operation', () => {
		sources = []
		renderButton()
		openReuse()
		expect(screen.getByText('Aucune opération précédente')).toBeTruthy()
	})

	it('ticks everything except what is already present, and copies the ticked Moyens', () => {
		sources = [{ id: 'op-1', name: 'Comptage de janvier', date: '2026-01-12', assetCount: 3 }]
		renderButton()
		openReuse()

		expect((screen.getByRole('checkbox', { name: /VSAV 1/ }) as HTMLInputElement).checked).toBe(
			true,
		)
		expect((screen.getByRole('checkbox', { name: /VSAV 2/ }) as HTMLInputElement).checked).toBe(
			false,
		)
		expect(screen.getByText('Déjà présent')).toBeTruthy()

		fireEvent.click(screen.getByRole('button', { name: 'Reprendre 2 moyens' }))
		expect(mutate).toHaveBeenCalledWith({
			operationId: OPERATION_ID,
			organizationId: ORG.id,
			sourceOperationId: 'op-1',
			assetIds: ['a1', 'a3'],
		})
	})

	it('unticks a whole Team with its box', () => {
		sources = [{ id: 'op-1', name: 'Comptage de janvier', date: '2026-01-12', assetCount: 3 }]
		renderButton()
		openReuse()
		// Partly ticked: the box ticks the whole Team first, then unticks it.
		fireEvent.click(screen.getByRole('checkbox', { name: 'Nord' }))
		expect(screen.getByRole('button', { name: 'Reprendre 3 moyens' })).toBeTruthy()
		fireEvent.click(screen.getByRole('checkbox', { name: 'Nord' }))
		expect(screen.getByRole('button', { name: 'Reprendre 1 moyen' })).toBeTruthy()
	})

	it('refuses more Moyens than the server takes at once', () => {
		sources = [{ id: 'op-1', name: 'Grand rassemblement', date: '2026-01-12', assetCount: 201 }]
		const assets = Array.from({ length: ASSET_COPY_MAX + 1 }, (_, index) => ({
			...PREVIEW.assets[0],
			id: `big-${index}`,
			name: `VSAV ${index}`,
			alreadyPresent: false,
		}))
		previews = { 'op-1': { ...PREVIEW, assets } }
		renderButton()
		openReuse()

		const copy = screen.getByRole('button', { name: `Reprendre ${ASSET_COPY_MAX + 1} moyens` })
		expect(copy.getAttribute('aria-disabled')).toBe('true')
		fireEvent.click(copy)
		expect(mutate).not.toHaveBeenCalled()

		fireEvent.click(screen.getByRole('checkbox', { name: /VSAV 0/ }))
		fireEvent.click(screen.getByRole('button', { name: `Reprendre ${ASSET_COPY_MAX} moyens` }))
		expect(mutate).toHaveBeenCalledOnce()
	})

	it('does not send the old ticks while the new Operation loads', () => {
		sources = [
			{ id: 'op-1', name: 'Comptage de janvier', date: '2026-01-12', assetCount: 3 },
			{ id: 'op-2', name: 'Comptage de février', date: '2026-02-09', assetCount: 3 },
		]
		renderButton()
		openReuse()
		fireEvent.change(screen.getByLabelText('Opération'), { target: { value: 'op-2' } })

		const copy = screen.getByRole('button', { name: /^Reprendre \d+ moyens?$/ })
		expect((copy as HTMLButtonElement).disabled).toBe(true)
		fireEvent.click(copy)
		expect(mutate).not.toHaveBeenCalled()
	})
})

const CSV = [
	'Nom;Type;Équipe',
	'VSAV 1;VSAV;Nord',
	'VSAV 1;VSAV;Nord',
	';VSAV;',
	'Drone 1;Drone;',
	'VSAV 9;vsav;',
].join('\r\n')

async function openFile(name: string, content: string) {
	sources = [{ id: 'op-1', name: 'Comptage de janvier', date: '2026-01-12', assetCount: 3 }]
	renderButton()
	fireEvent.click(screen.getByRole('button', { name: 'Depuis un fichier' }))
	const file = new File([content], name, { type: 'text/csv' })
	fireEvent.change(screen.getByLabelText('Choisir un fichier'), { target: { files: [file] } })
	await waitFor(() => expect(screen.queryByText('Lecture du fichier…')).toBeNull())
}

const checkbox = (name: RegExp) => screen.getByRole('checkbox', { name }) as HTMLInputElement

describe('AddAssetsMenu, from a file', () => {
	it('recognizes the columns and imports only the good lines, a new Type chosen by hand', async () => {
		assets = [{ name: 'VSAV 9', organizationId: ORG.id }]
		await openFile('moyens.csv', CSV)

		expect((screen.getByLabelText('Type') as HTMLSelectElement).value).toBe('1')
		expect(checkbox(/Ligne 2/).checked).toBe(true)
		expect(checkbox(/Ligne 3/).checked).toBe(false)
		expect(screen.getByText('En double dans le fichier')).toBeTruthy()
		expect(checkbox(/Ligne 4/).disabled).toBe(true)
		expect(screen.getByText('Nom vide')).toBeTruthy()
		// « Drone » is no Type of the Operation: nothing is picked for it.
		expect(checkbox(/Ligne 5/).disabled).toBe(true)
		expect(screen.getByText('Type à choisir')).toBeTruthy()
		expect(checkbox(/Ligne 6/).checked).toBe(false)
		expect(screen.getByText('Déjà présent')).toBeTruthy()

		fireEvent.change(screen.getByLabelText('Type « Drone »'), { target: { value: DRONE_TYPE } })
		fireEvent.click(screen.getByRole('button', { name: 'Importer 2 moyens' }))
		expect(mutate).toHaveBeenCalledWith({
			operationId: OPERATION_ID,
			organizationId: ORG.id,
			rows: [
				{ name: 'VSAV 1', assetTypeId: VSAV_TYPE, teamName: 'Nord' },
				{ name: 'Drone 1', assetTypeId: DRONE_TYPE, teamName: null },
			],
		})
	})

	it('leaves out a Type marked « Ne pas importer »', async () => {
		await openFile('moyens.csv', CSV)
		fireEvent.change(screen.getByLabelText('Type « Drone »'), { target: { value: '__skip__' } })
		expect(checkbox(/Ligne 5/).disabled).toBe(true)
		expect(screen.getByText('Non importé')).toBeTruthy()
		expect(screen.getByRole('button', { name: 'Importer 2 moyens' })).toBeTruthy()
	})

	it('ticks nothing when the file was already imported', async () => {
		assets = ['VSAV 1', 'Drone 1', 'VSAV 9'].map((name) => ({ name, organizationId: ORG.id }))
		await openFile('moyens.csv', CSV)
		fireEvent.change(screen.getByLabelText('Type « Drone »'), { target: { value: DRONE_TYPE } })
		expect(screen.getAllByText('Déjà présent')).toHaveLength(4)
		const button = screen.getByRole('button', { name: 'Importer 0 moyen' })
		expect((button as HTMLButtonElement).disabled).toBe(true)
	})

	it('names an empty Type cell among the values to choose', async () => {
		await openFile('moyens.csv', 'Nom;Type\nVSAV 1;\nVSAV 2;VSAV')
		fireEvent.change(screen.getByLabelText('Type « vide »'), { target: { value: VSAV_TYPE } })
		expect(screen.queryByLabelText('Type des moyens')).toBeNull()
		expect(screen.getByRole('button', { name: 'Importer 2 moyens' })).toBeTruthy()
	})

	it('shows another message for a file that is no spreadsheet', async () => {
		await openFile('photo.pdf', 'x')
		expect(screen.getByRole('alert').textContent).toBe('Choisissez un fichier .xlsx ou .csv.')
	})

	it('asks for one Type for the whole file without a Type column', async () => {
		await openFile('moyens.csv', 'Nom\nVSAV 1\nVSAV 2')
		fireEvent.change(screen.getByLabelText('Type des moyens'), { target: { value: VSAV_TYPE } })
		fireEvent.click(screen.getByRole('button', { name: 'Importer 2 moyens' }))
		expect(mutate.mock.calls[0]?.[0].rows).toHaveLength(2)
	})

	it('counts every line as a Moyen once the title box is unticked', async () => {
		await openFile('moyens.csv', 'VSAV 1;VSAV\nVSAV 2;VSAV')
		fireEvent.click(screen.getByRole('checkbox', { name: 'La première ligne contient les titres' }))
		fireEvent.change(screen.getByLabelText('Type'), { target: { value: '1' } })
		expect(screen.getByRole('button', { name: 'Importer 2 moyens' })).toBeTruthy()
	})

	it('refuses more than 500 Moyens when the file has no titles', async () => {
		const lines = Array.from({ length: 501 }, (_, index) => `VSAV ${index};VSAV`)
		await openFile('moyens.csv', lines.join('\n'))
		fireEvent.click(screen.getByRole('checkbox', { name: 'La première ligne contient les titres' }))
		expect(screen.getByRole('alert').textContent).toBe('Fichier trop grand, 500 lignes maximum.')
	})

	it('refuses the old .xls format', async () => {
		await openFile('moyens.xls', 'x')
		expect(screen.getByRole('alert').textContent).toBe(
			'Enregistrez le fichier en .xlsx ou en .csv.',
		)
	})
})
