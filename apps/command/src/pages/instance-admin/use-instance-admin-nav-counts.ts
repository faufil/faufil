import { useQuery } from '@tanstack/react-query'

import type { NavCountKey } from '@/lib/instance-admin-nav'
import { useTRPC } from '@/lib/trpc'

// Invitations and Retours are things to act on: no number when there is none.
const HIDDEN_AT_ZERO: readonly NavCountKey[] = ['invitations', 'feedback']

// The numbers at the right of the menu. Organisations, Utilisateurs and Opérations
// (open ones) come from the one `getStats` query; the others reuse the query their
// own page makes, so opening the page reads from the same cache. A number still
// loading is left out.
export function useInstanceAdminNavCounts(): Partial<Record<NavCountKey, number>> {
	const trpc = useTRPC()
	const stats = useQuery(trpc.instanceAdmin.getStats.queryOptions())
	const invites = useQuery(trpc.organizationProvisioningInvite.list.queryOptions())
	const feedback = useQuery(trpc.feedback.list.queryOptions({ status: 'new' }))
	const agents = useQuery(trpc.instanceAgent.list.queryOptions())
	const applications = useQuery(trpc.instanceApplication.list.queryOptions())
	const apiKeys = useQuery(trpc.instanceApiKey.list.queryOptions())

	const counts: Partial<Record<NavCountKey, number | undefined>> = {
		organizations: stats.data?.organizations.total,
		invitations: invites.data?.filter((invite) => invite.status === 'pending').length,
		users: stats.data?.users.total,
		operations: stats.data?.operations.byStatus.ACTIVE,
		feedback: feedback.data?.length,
		agents: agents.data?.length,
		applications: applications.data?.length,
		apiKeys: apiKeys.data?.filter((key) => !key.revoked).length,
	}
	const shown: Partial<Record<NavCountKey, number>> = {}
	for (const [key, value] of Object.entries(counts) as [NavCountKey, number | undefined][]) {
		if (value === undefined) continue
		if (value === 0 && HIDDEN_AT_ZERO.includes(key)) continue
		shown[key] = value
	}
	return shown
}
