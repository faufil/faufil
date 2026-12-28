import { type OperationRole, operationRoleSchema } from '@faufil/domain'
import { useTranslation } from 'react-i18next'

import { Select } from '@/components/ui/select'

import { OPERATION_ROLE_ORDER } from './operation-members-filter'

// The Participants table's role filter.
export function RoleFilter({
	value,
	onChange,
}: {
	value: OperationRole | null
	onChange: (role: OperationRole | null) => void
}) {
	const { t } = useTranslation()
	return (
		<Select
			aria-label={t('operationMembers.roleFilter')}
			className="w-fit"
			value={value ?? ''}
			onChange={(e) =>
				onChange(e.target.value === '' ? null : operationRoleSchema.parse(e.target.value))
			}
		>
			<option value="">{t('operationMembers.allRoles')}</option>
			{OPERATION_ROLE_ORDER.map((role) => (
				<option key={role} value={role}>
					{t(`operationMembers.role.${role}`)}
				</option>
			))}
		</Select>
	)
}
