import { createI18nInstance } from '@faufil/i18n'
import { fireEvent, render, screen } from '@testing-library/react'
import { Users } from 'lucide-react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { organizationDeletionLosses } from '@/pages/organization-workspace/organization-danger-zone'
import { DeleteWithLossesDialog, deletionNameMatches } from './delete-with-losses-dialog'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

describe('deletionNameMatches', () => {
	it.each([
		['Secours du Val', 'Secours du Val', true],
		['  Secours du Val ', 'Secours du Val', true],
		['secours du val', 'Secours du Val', false],
		['Secours', 'Secours du Val', false],
		['', 'Secours du Val', false],
	])('%j against %j is %j', (typed, name, expected) => {
		expect(deletionNameMatches(typed, name)).toBe(expected)
	})
})

// Deleting an Organization: its own losses, and the sentence on shared Operations.
describe('organizationDeletionLosses', () => {
	const t = i18n.t.bind(i18n)

	it('counts the members when they are known', () => {
		expect(organizationDeletionLosses(t, 12).map((loss) => loss.label)).toEqual([
			'12 membres',
			'ses opérations, avec leurs moyens, traces et messages',
			'ses modèles et réglages',
		])
	})

	it('names them without a number while loading', () => {
		expect(organizationDeletionLosses(t, undefined)[0]?.label).toBe('ses membres')
	})
})

describe('DeleteWithLossesDialog', () => {
	it('shows the note, offers no export without one, and deletes once the name matches', () => {
		const onConfirm = vi.fn()
		render(
			<I18nextProvider i18n={i18n}>
				<DeleteWithLossesDialog
					open
					onOpenChange={vi.fn()}
					name="Secours du Val"
					losses={[{ icon: Users, label: '12 membres' }]}
					note="Les opérations partagées gardent leur historique."
					typeNameLabel="Recopier le nom de l’organisation"
					isPending={false}
					onConfirm={onConfirm}
				/>
			</I18nextProvider>,
		)
		expect(screen.getByText('Les opérations partagées gardent leur historique.')).toBeTruthy()
		expect(screen.queryByRole('button', { name: 'Exporter avant de supprimer' })).toBeNull()
		const confirm = screen.getByRole('button', { name: 'Supprimer définitivement' })
		fireEvent.click(confirm)
		expect(onConfirm).not.toHaveBeenCalled()
		fireEvent.change(screen.getByLabelText('Recopier le nom de l’organisation'), {
			target: { value: 'Secours du Val' },
		})
		fireEvent.click(confirm)
		expect(onConfirm).toHaveBeenCalledTimes(1)
	})
})
