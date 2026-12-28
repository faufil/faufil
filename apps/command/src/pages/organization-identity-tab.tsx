import { useOrganizationTab } from './organization-detail-page'
import { IdentityPanel } from './organization-workspace/identity-panel'

// The Identité page, its fields read-only for a Membre (`canManage` is false).
export function OrganizationIdentityTab() {
	const { organization, canManage } = useOrganizationTab()
	if (!organization) return null
	return <IdentityPanel organization={organization} canManage={canManage} />
}
