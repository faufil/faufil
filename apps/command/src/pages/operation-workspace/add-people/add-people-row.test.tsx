import { createI18nInstance } from '@faufil/i18n'
import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { AddPeopleRow } from './add-people-row'
import { parseQuery } from './parse-query'
import { personRows } from './person-rows'

const i18n = createI18nInstance('fr')

beforeAll(async () => {
	if (!i18n.isInitialized) {
		await new Promise<void>((resolve) => i18n.on('initialized', () => resolve()))
	}
})

// « Ajouter des personnes »: an Agent of the Organization shows its role, not its address.
describe('AddPeopleRow and Agents', () => {
	it('shows an Agent with its robot, its badge and its Organization Role', () => {
		const [section] = personRows({
			query: parseQuery(''),
			me: { userId: 'me', email: 'me@example.org' },
			myOrganizationId: 'org',
			isAdmin: true,
			canAssign: true,
			organizationMembers: [
				{
					userId: 'bot',
					userName: 'Agent debug',
					userEmail: 'agent-bot@agent.navis.invalid',
					isAgent: true,
					role: 'MEMBER',
				},
			],
			operationMembers: [],
			operationInvitations: [],
			organizationInvitationEmails: [],
			assignments: [],
			assets: [],
			hiddenAssetIds: new Set(),
			statuses: new Map(),
			now: new Date(),
		})
		const row = section?.rows[0]
		if (!row) throw new Error('no row')
		render(
			<I18nextProvider i18n={i18n}>
				<AddPeopleRow
					row={row}
					organizationName="Secours du Val"
					onAction={vi.fn()}
					onCancel={vi.fn()}
				/>
			</I18nextProvider>,
		)
		expect(screen.getByText('Organisation : Membre')).toBeTruthy()
		expect(screen.queryByText(/agent\.navis\.invalid/)).toBeNull()
		expect(screen.getByTestId('agent-avatar')).toBeTruthy()
		expect(screen.getByText('Agent')).toBeTruthy()
	})
})
