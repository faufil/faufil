import { psql } from './psql'

// Positions are only kept from the opening of the Operation on. Opens it, with its opening
// dated back so a spec may report readings captured in the past.
export function openOperation(operationId: string): void {
	psql(
		`UPDATE operations SET status = 'ACTIVE', activated_at = '2000-01-01T00:00:00Z' WHERE id = '${operationId}'`,
	)
}
