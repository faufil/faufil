import type { OperationStatus } from '@faufil/domain'

export interface OperationStatusTransition {
	from: OperationStatus
	to: OperationStatus
}

// Which `operations.statusChangeConfirm.*` copy a transition shows. Going
// back from CLOSED to ACTIVE is a reopening, and its confirmation says « Rouvrir »,
// like the step button that triggers it, not « Ouvrir ».
export function statusConfirmCopyKey({ from, to }: OperationStatusTransition) {
	return from === 'CLOSED' && to === 'ACTIVE' ? 'REOPEN' : to
}
