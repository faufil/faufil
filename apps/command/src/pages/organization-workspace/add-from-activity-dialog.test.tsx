import { getActivity } from '@faufil/domain'
import { createI18nInstance } from '@faufil/i18n'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// « Ajouter depuis une activité » on the Types pages of the Modèles.
const lists: Record<string, { id: string; name: string; position: number }[]> = {}
const mutate = vi.fn()
const invalidateQueries = vi.fn()
const toastSuccess = vi.fn()
let onSuccess: ((result: unknown) => void) | undefined

vi.mock('@tanstack/react-query', () => ({
	useQuery: (options: { key: string }) => ({ data: lists[options.key] }),
	useMutation: (options?: { onSuccess?: (result: unknown) => void }) => {
		if (options?.onSuccess) onSuccess = options.onSuccess
		return { mutate, isPending: false }
	},
	useQueryClient: () => ({ invalidateQueries }),
}))
vi.mock('@/lib/trpc', () => {
	const list = (key: string) => ({
		list: { queryOptions: () => ({ key }), queryKey: () => [key] },
		reorder: { mutationOptions: (options: unknown) => options },
	})
	return {
		useTRPC: () => ({
			poiTypeTemplate: list('poi'),
			zoneTypeTemplate: list('zone'),
			assetTypeTemplate: list('asset'),
			organization: { addTypesFromActivity: { mutationOptions: (options: unknown) => options } },
		}),
	}
})
vi.mock('sonner', () => ({ toast: { success: (text: string) => toastSuccess(text) } }))
vi.mock('@tanstack/react-router', () => ({
	Link: ({ children }: { children: unknown }) => children,
	getRouteApi: () => ({}),
}))
vi.mock('@/hooks/use-organization-counts', () => ({
	useOrganizationActivity: () => ({ activeCount: 0 }),
}))
vi.mock('@/components/type-dialogs', () => ({
	CreatePoiTypeTemplateDialog: () => <button type="button">Créer un type</button>,
	CreateAssetTypeTemplateDialog: () => <button type="button">Créer un type</button>,
	EditPoiTypeTemplateDialog: () => null,
	DeletePoiTypeTemplateDialog: () => null,
	EditAssetTypeTemplateDialog: () => null,
	DeleteAssetTypeTemplateDialog: () => null,
}))

const { TemplatesPanel } = await import('./templates-panel')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const row = (name: string, position: number) => ({ id: `id-${name}`, name, position })
const general = getActivity('general')
const event = getActivity('event')

beforeEach(() => {
	mutate.mockReset()
	invalidateQueries.mockReset()
	toastSuccess.mockReset()
	// Started from « Général »: all its Types are there, plus « Victime » under another case.
	lists.poi = [...general.poiTypes.map((type, i) => row(type.name.fr, i)), row('VICTIME', 9)]
	lists.zone = general.zoneTypes.map((type, i) => row(type.name.fr, i))
	lists.asset = general.assetTypes.map((type, i) => row(type.name.fr, i))
})

function renderPage(canManage = true) {
	return render(
		<I18nextProvider i18n={i18n}>
			<TemplatesPanel organizationId="org-1" canManage={canManage} section="poi-types" />
		</I18nextProvider>,
	)
}

async function openDialog() {
	const user = userEvent.setup()
	renderPage()
	await user.click(screen.getByRole('button', { name: 'Ajouter depuis une activité' }))
	return { user, dialog: screen.getByRole('dialog') }
}

const submitButton = (dialog: HTMLElement, count: number) =>
	within(dialog).getByRole('button', { name: `Ajouter ${count} types` }) as HTMLButtonElement

const total = (activity: typeof event) =>
	activity.poiTypes.length + activity.zoneTypes.length + activity.assetTypes.length

describe('Ajouter depuis une activité', () => {
	it('is absent for whoever cannot change the Modèles', () => {
		renderPage(false)
		expect(screen.queryByRole('button', { name: 'Ajouter depuis une activité' })).toBeNull()
	})

	it('opens on the first Activity with something to add, the open page first', async () => {
		const { dialog } = await openDialog()
		expect((within(dialog).getByLabelText('Activité') as HTMLSelectElement).value).toBe(
			'mountain-rescue',
		)
		const headings = within(dialog)
			.getAllByRole('heading', { level: 3 })
			.map((heading) => heading.textContent)
		expect(headings[0]).toMatch(/^Types de POI/)
	})

	it('greys a Type already in the list and rechecks when the Activity changes', async () => {
		const { user, dialog } = await openDialog()
		await user.selectOptions(within(dialog).getByLabelText('Activité'), 'event')

		const victim = within(dialog).getByRole('checkbox', { name: /Victime/ }) as HTMLInputElement
		expect(victim.disabled).toBe(true)
		expect(victim.checked).toBe(false)
		within(victim.closest('label') as HTMLElement).getByText('Déjà dans la liste')
		// Already there: Victime, Point de rassemblement, Poste de secours, Poste de commandement,
		// Véhicule.
		const taken = 5
		expect(submitButton(dialog, total(event) - taken).disabled).toBe(false)

		await user.click(within(dialog).getByRole('checkbox', { name: /Moto/ }))
		expect(submitButton(dialog, total(event) - taken - 1).disabled).toBe(false)
		await user.selectOptions(within(dialog).getByLabelText('Activité'), 'mountain-rescue')
		await user.selectOptions(within(dialog).getByLabelText('Activité'), 'event')
		expect(
			(within(dialog).getByRole('checkbox', { name: /Moto/ }) as HTMLInputElement).checked,
		).toBe(true)
	})

	it('disables the button when nothing is checked', async () => {
		const { user, dialog } = await openDialog()
		await user.selectOptions(within(dialog).getByLabelText('Activité'), 'event')
		for (const box of within(dialog).getAllByRole('checkbox')) {
			if (!(box as HTMLInputElement).disabled && (box as HTMLInputElement).checked) {
				await user.click(box)
			}
		}
		const submit = within(dialog).getByRole('button', { name: /^Ajouter 0 types?$/ })
		expect((submit as HTMLButtonElement).disabled).toBe(true)
	})

	it('sends the checked keys, then says how many were added and refreshes the three lists', async () => {
		const { user, dialog } = await openDialog()
		await user.selectOptions(within(dialog).getByLabelText('Activité'), 'event')
		await user.click(within(dialog).getByRole('button', { name: /^Ajouter \d+ types$/ }))

		const input = mutate.mock.calls[0]?.[0]
		expect(input).toMatchObject({ organizationId: 'org-1', activity: 'event', locale: 'fr' })
		expect(input.poiTypeKeys).not.toContain('casualty')
		expect(input.zoneTypeKeys).toEqual(event.zoneTypes.map((type) => type.key))

		onSuccess?.({ poiTypes: 5, zoneTypes: 4, assetTypes: 3 })
		expect(toastSuccess).toHaveBeenCalledWith('12 types ajoutés')
		expect(invalidateQueries.mock.calls.map(([options]) => options.queryKey[0])).toEqual([
			'poi',
			'zone',
			'asset',
		])
	})
})
