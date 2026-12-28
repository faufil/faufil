import { AdminOnlyPage } from '@/components/admin-only-page'
import { isOrgAdmin } from '@/lib/authorization'

import { useOrganizationTab } from './organization-detail-page'
import { ConsumptionPanel } from './organization-workspace/consumption-panel'

// Admin-only, like `organization.consumption`. Anyone else is told so.
export function OrganizationConsumptionTab() {
	const { organizationId, organization } = useOrganizationTab()
	if (!organization) return null
	if (!isOrgAdmin(organization.myRole)) return <AdminOnlyPage />
	return <ConsumptionPanel organizationId={organizationId} />
}
