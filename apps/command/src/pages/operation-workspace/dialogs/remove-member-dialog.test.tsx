import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { MemberRow } from './rows'

function makeTrpcProxy(): unknown {
	return new Proxy(() => {}, {
		get: (_target, prop) =>
			prop === 'queryKey' || prop === 'mutationOptions' ? () => ({}) : makeTrpcProxy(),
	})
}

const workspace = {
	activeAssignments: [{ userId: 'u-crew', assetName: 'Binôme Laval' }],
}

vi.mock('@tanstack/react-query', () => ({
	useMutation: () => ({ mutate: vi.fn(), isPending: false, error: null }),
	useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}))
vi.mock('@/lib/trpc', () => ({ useTRPC: () => makeTrpcProxy() }))
vi.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, values?: { assetName?: string }) =>
			values?.assetName ? `${key}:${values.assetName}` : key,
	}),
}))
vi.mock('../workspace-context', () => ({ useOperationWorkspace: () => workspace }))

const { RemoveMemberDialog } = await import('./remove-member-dialog')

function member(userId: string): MemberRow {
	return { userId, userEmail: `${userId}@example.org` } as MemberRow
}

// Removing a person also ends their Assignment, so the confirmation says so.
describe('RemoveMemberDialog', () => {
	it('names the Moyen the person will also leave', () => {
		render(
			<RemoveMemberDialog member={member('u-crew')} operationId="op-1" onOpenChange={vi.fn()} />,
		)

		expect(screen.getByText(/operationMembers\.removeAlsoLeavesAsset:Binôme Laval/)).not.toBeNull()
	})

	it('says nothing more for a person with no Moyen', () => {
		render(
			<RemoveMemberDialog member={member('u-free')} operationId="op-1" onOpenChange={vi.fn()} />,
		)

		expect(screen.queryByText(/removeAlsoLeavesAsset/)).toBeNull()
		expect(screen.getByText('common.deleteConfirmDescription')).not.toBeNull()
	})
})
