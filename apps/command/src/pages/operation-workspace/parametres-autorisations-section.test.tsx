import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { OperationRow } from './dialogs'

const mutate = vi.fn(() => Promise.resolve())
vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutateAsync: mutate, isPending: false }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
function makeAutoTrpc(): unknown {
	const callable = () => ({})
	return new Proxy(callable, { get: () => makeAutoTrpc() })
}
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeAutoTrpc() }))

const { I18nextProvider } = await import('react-i18next')
const { AutorisationsSection } = await import('./parametres-autorisations-section')

const i18n = createI18nInstance('fr')
beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

const operation = {
	id: 'operation',
	selfServiceAssetChangeEnabled: true,
	fieldRepliesEnabled: true,
	fieldPoiCreationEnabled: true,
	fieldPoiSelfAssignmentEnabled: true,
	fieldTourReorderEnabled: false,
	tourAutoAdvanceEnabled: false,
} as OperationRow

function renderSection(props: { editable?: boolean } = {}) {
	render(
		<I18nextProvider i18n={i18n}>
			<AutorisationsSection operation={operation} editable={props.editable ?? true} />
		</I18nextProvider>,
	)
}

describe('AutorisationsSection', () => {
	it('has one switch per field action, reflecting the Operation', () => {
		renderSection()
		const switches = screen.getAllByRole('switch')
		expect(switches).toHaveLength(6)
		expect(
			screen.getByRole('switch', { name: 'Changer de moyen' }).getAttribute('aria-checked'),
		).toBe('true')
		expect(
			screen.getByRole('switch', { name: 'Réordonner sa tournée' }).getAttribute('aria-checked'),
		).toBe('false')
	})

	it('saves the flipped permission', () => {
		renderSection()
		fireEvent.click(screen.getByRole('switch', { name: 'Réordonner sa tournée' }))
		expect(mutate).toHaveBeenCalledWith({ id: 'operation', fieldTourReorderEnabled: true })
	})

	it('saves « Passer seul au POI suivant »', () => {
		renderSection()
		fireEvent.click(screen.getByRole('switch', { name: 'Passer seul au POI suivant' }))
		expect(mutate).toHaveBeenCalledWith({ id: 'operation', tourAutoAdvanceEnabled: true })
	})

	// A Membre, an Éditeur or a closed Operation: values, no switch.
	it('reads each permission as a value when it cannot be changed', () => {
		renderSection({ editable: false })
		expect(screen.queryAllByRole('switch')).toHaveLength(0)
		const value = (label: string) => screen.getByText(label, { selector: 'dt' }).nextSibling
		expect(value('Réordonner sa tournée')?.textContent).toBe('Interdit')
		expect(value('Changer de moyen')?.textContent).toBe('Autorisé')
	})

	it('previews what the crew can and cannot do', () => {
		renderSection()
		expect(screen.getAllByLabelText('Autorisé')).toHaveLength(4)
		expect(screen.getAllByLabelText('Interdit')).toHaveLength(2)
	})
})
