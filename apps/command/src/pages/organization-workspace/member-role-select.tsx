import { type OrganizationRole, organizationRoleSchema } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import type { MemberRow } from './member-dialogs'

export const ROLE_ORDER: readonly OrganizationRole[] = ['ADMIN', 'EDITOR', 'MEMBER']

const ROLE_TONE: Record<OrganizationRole, string> = {
	ADMIN: 'bg-primary/12 text-primary',
	EDITOR: 'bg-blue-500/15 text-blue-700 dark:text-blue-400',
	MEMBER: 'bg-muted text-foreground',
}

// A Member's role, changed in place by an Admin (the table and the phone rows).
export function MemberRoleSelect({
	organizationId,
	member,
	disabled,
}: {
	organizationId: string
	member: MemberRow
	disabled: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const updateRole = useMutation(
		trpc.organizationMember.updateRole.mutationOptions({
			onSuccess: () =>
				queryClient.invalidateQueries({
					queryKey: trpc.organizationMember.list.queryKey({ organizationId }),
				}),
		}),
	)

	return (
		<Select
			aria-label={t('organizationMembers.changeRole', {
				role: t(`organizationMembers.role.${member.role}`),
				name: member.userName,
			})}
			className={cn(
				'h-7 w-fit rounded-full border-0 px-3 font-medium disabled:opacity-100',
				ROLE_TONE[member.role],
			)}
			value={member.role}
			disabled={disabled || updateRole.isPending}
			onChange={(e) =>
				updateRole.mutate({
					organizationId,
					userId: member.userId,
					role: organizationRoleSchema.parse(e.target.value),
				})
			}
		>
			{ROLE_ORDER.map((role) => (
				<option key={role} value={role}>
					{t(`organizationMembers.role.${role}`)}
				</option>
			))}
		</Select>
	)
}
