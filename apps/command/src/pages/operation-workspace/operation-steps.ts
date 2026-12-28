import type { OperationStatus } from '@faufil/domain'

export const STEPS: OperationStatus[] = ['PREPARING', 'ACTIVE', 'CLOSED']

// The button that moves the Operation to the next step. A closed Operation can still
// be reopened, as the status select it replaces allowed.
export const NEXT_STATUS: Record<OperationStatus, OperationStatus> = {
	PREPARING: 'ACTIVE',
	ACTIVE: 'CLOSED',
	CLOSED: 'ACTIVE',
}

export function formatDate(iso: string | null, language: string): string | null {
	return iso
		? new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(iso))
		: null
}
