import type { OrganizationRole } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

interface RoleBadgeProps {
	role: OrganizationRole | null | undefined
}

export function RoleBadge({ role }: RoleBadgeProps) {
	const { t } = useTranslation()

	if (!role) return null

	return <Badge variant="outline">{t(`common.role.${role}`)}</Badge>
}
