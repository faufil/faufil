import { TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE } from '@faufil/domain'
import { useState } from 'react'

import type { OperationSummary } from '@/components/operation-card'

import { type OperationRowAccess, useRefreshOperationList } from './operation-access'
import {
	TrialBlockedDialog,
	type TrialBlocker,
	blockingTrialOperation,
} from './trial-blocked-dialog'

export type { TrialBlocker }

// The Operation that blocks a new one in a trial Organization, with what the caller
// may do with it. Null when nothing blocks.
export function trialBlockerFor(
	operations: readonly OperationSummary[] | undefined,
	accessTo: (operationId: string) => OperationRowAccess,
): TrialBlocker | null {
	const operation = blockingTrialOperation(operations)
	if (!operation) return null
	const { myRole } = accessTo(operation.id)
	return { operation, isOperationAdmin: myRole === 'ADMIN', canOpen: myRole !== undefined }
}

// The create form of an Organization, gated at the trial Tier: while
// `trialBlocker` is set, opening the form opens TrialBlockedDialog instead, and the form
// opens once that Operation is closed or deleted. Without a blocker, the form opens as usual.
export function useTrialGate(organizationId: string, trialBlocker?: TrialBlocker | null) {
	const refreshOperationList = useRefreshOperationList(organizationId)
	const [formOpen, setFormOpen] = useState(false)
	const [blockedOpen, setBlockedOpen] = useState(false)

	return {
		formDialog: {
			open: formOpen,
			onOpenChange: (next: boolean) => {
				if (next && trialBlocker) setBlockedOpen(true)
				else setFormOpen(next)
			},
		},
		// The list was out of date: the toast says why (resolveErrorToastKey), then the
		// reloaded list names the blocking Operation in the same window as a click would.
		onCreateError: async (error: { message: string }) => {
			if (error.message !== TRIAL_ONE_OPERATION_AT_A_TIME_MESSAGE) return
			setFormOpen(false)
			await refreshOperationList()
			setBlockedOpen(true)
		},
		blockedDialog: trialBlocker && (
			<TrialBlockedDialog
				{...trialBlocker}
				organizationId={organizationId}
				open={blockedOpen}
				onOpenChange={setBlockedOpen}
				onCleared={() => setFormOpen(true)}
			/>
		),
	}
}
