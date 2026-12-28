import { useQuery } from '@tanstack/react-query'

import type { NavCountKey, NavTab } from '@/lib/instance-admin-nav'
import { useTRPC } from '@/lib/trpc'

// The numbers next to a sub-tab (mockup admin-02, admin-09): Organizations on
// the instance, provisioning invitations still pending, feedback still to triage.
// Only the shown tab's queries run; each reuses the query its own page already makes,
// so opening the page reads from the same cache.
export function useInstanceAdminNavCounts(
	activeTab: NavTab | undefined,
): Partial<Record<NavCountKey, number>> {
	const trpc = useTRPC()
	const wants = (key: NavCountKey) =>
		activeTab?.subTabs.some((subTab) => 'countKey' in subTab && subTab.countKey === key) ?? false

	const stats = useQuery({
		...trpc.instanceAdmin.getStats.queryOptions(),
		enabled: wants('organizations'),
	})
	const invites = useQuery({
		...trpc.organizationProvisioningInvite.list.queryOptions(),
		enabled: wants('invitations'),
	})
	const feedback = useQuery({
		...trpc.feedback.list.queryOptions({ status: 'new' }),
		enabled: wants('feedback'),
	})

	return {
		organizations: stats.data?.organizations.total,
		invitations: invites.data?.filter((invite) => invite.status === 'pending').length,
		feedback: feedback.data?.length,
	}
}
