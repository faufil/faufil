import { describe, expect, it } from 'vitest'

import {
	describeOperationJournalConsultation,
	describeRecentActionsConsultation,
} from './instance-journal'

// The Registre d'instance writes the consulted period in Paris days, so a
// filter starting at midnight in Paris does not read as the day before on a UTC server.
describe('instance Journal consultation period', () => {
	const filter = { from: new Date('2026-12-21T23:00:00Z'), to: new Date('2026-12-22T22:59:00Z') }

	it('writes the Paris day for an Operation Journal consultation', () => {
		expect(describeOperationJournalConsultation('Op', 'Org', filter)).toContain(
			'Période : 22/12/2026 → 22/12/2026.',
		)
	})

	it('writes the Paris day for the recent actions feed', () => {
		expect(describeRecentActionsConsultation(filter, 50)).toContain(
			'Période : 22/12/2026 → 22/12/2026.',
		)
	})
})
