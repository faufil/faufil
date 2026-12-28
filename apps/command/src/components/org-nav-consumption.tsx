import type { OrganizationRole } from '@faufil/domain'
import { HardDrive } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { NavEntry, ROOT } from '@/components/org-nav-entry'
import { isOrgAdmin } from '@/lib/authorization'

// The Consommation entry, shown to an admin only (the page answers anyone else not found).
export function OrgConsumptionNavEntry({
	organizationId,
	myRole,
}: {
	organizationId: string
	myRole: OrganizationRole | null | undefined
}) {
	const { t } = useTranslation()
	if (!isOrgAdmin(myRole)) return null
	return (
		<NavEntry
			organizationId={organizationId}
			to={`${ROOT}/consumption`}
			icon={HardDrive}
			label={t('organizationWorkspace.nav.consumption')}
		/>
	)
}
