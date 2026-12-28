import { resolveOwnOrganizationId } from '../position-report'
import type { RealtimeBusEvent } from '../realtime-events'

// How long `subscribeField` trusts the caller's Organization it last read. An
// `assignment.changed` about the caller drops it at once; this bound covers the
// assignments that end without one (a deleted account or Organization).
export const OWN_ORGANIZATION_TTL_MS = 30_000

// The visibility rule, unchanged: a crew member sees the positions of their own
// Organization's Moyens only, and none without an assignment. The Moyen's Organization
// travels on the event; the caller's is read once per subscription, not once per event,
// since every phone of the Operation pays that read for every position received.
export function createFieldPositionVisibility(userId: string, operationId: string) {
	let known: { organizationId: string | null; readAt: number } | null = null

	async function ownOrganizationId(): Promise<string | null> {
		if (known && Date.now() - known.readAt < OWN_ORGANIZATION_TTL_MS) return known.organizationId
		const readAt = Date.now()
		known = { organizationId: await resolveOwnOrganizationId(userId, operationId), readAt }
		return known.organizationId
	}

	return {
		// Called for every event of the subscription, before it is yielded.
		observe(event: RealtimeBusEvent): void {
			if (event.type === 'assignment.changed' && event.userId === userId) known = null
		},
		async isVisible(event: { organizationId: string }): Promise<boolean> {
			return event.organizationId === (await ownOrganizationId())
		},
	}
}
