import type { OperationStatus, OperationType } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'

interface OperationMetaProps {
	status: OperationStatus
	type: OperationType
}

// Distinct color per status (yellow/blue/gray), shared with the header's status menu.
// yellow-700 on its own tint is 4.33:1, yellow-800 reads.
export const OPERATION_STATUS_CLASSES: Record<OperationStatus, string> = {
	PREPARING: 'border-transparent bg-yellow-500/15 text-yellow-800 dark:text-yellow-400',
	ACTIVE: 'border-transparent bg-blue-500/15 text-blue-700 dark:text-blue-400',
	CLOSED: 'border-transparent bg-gray-500/15 text-gray-700 dark:text-gray-400',
}

export function OperationMeta({ status, type }: OperationMetaProps) {
	const { t } = useTranslation()

	return (
		<div className="flex items-center gap-1.5">
			<Badge className={OPERATION_STATUS_CLASSES[status]}>{t(`operations.status.${status}`)}</Badge>
			{/* REAL is the default/unmarked case — only TRAINING gets a badge, so a
			live Operation never looks like it might be a drill. */}
			{type === 'TRAINING' && <Badge variant="warning">{t('operations.typeTraining')}</Badge>}
		</div>
	)
}
