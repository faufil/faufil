import type { OperationRole } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

interface OperationRoleBadgeProps {
	role: OperationRole | null | undefined
}

export function OperationRoleBadge({ role }: OperationRoleBadgeProps) {
	const { t } = useTranslation()

	if (!role) return null

	return <Badge variant="outline">{t(`operationMembers.role.${role}`)}</Badge>
}
