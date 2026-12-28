import { type OperationRole, operationRoleSchema } from '@faufil/domain'
import { useMutation } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SavedIndicator, useSettingSave } from '@/components/setting-row'
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { useTRPC } from '@/lib/trpc'
import { cn } from '@/lib/utils'

import type { MemberRow } from './dialogs/rows'
import { OPERATION_ROLE_ORDER } from './operation-members-filter'
import { operationRoleSelectClass } from './operation-roles-hint'

// The check sits on the left, as in design-refs/2280 (04-participants).
const ITEM_CLASS =
	'items-start py-2 pr-2 pl-7 data-[state=checked]:bg-primary/12 [&_[data-slot=dropdown-menu-radio-item-indicator]]:top-2.5 [&_[data-slot=dropdown-menu-radio-item-indicator]]:right-auto [&_[data-slot=dropdown-menu-radio-item-indicator]]:left-2'

// A role change that asks first: giving the Admin role, or leaving it yourself.
export function needsRoleConfirmation(
	current: OperationRole,
	next: OperationRole,
	isSelf: boolean,
): boolean {
	if (current === next) return false
	return next === 'ADMIN' || (isSelf && current === 'ADMIN')
}

interface OperationRoleMenuProps {
	name: string
	role: OperationRole
	disabled: boolean
	// The only human Admin: every other role is out of reach until someone else is Admin.
	onlyAdmin: boolean
	onChoose: (role: OperationRole) => void
}

// The five Operation Roles, one line each, as a keyboard menu named after the person.
export function OperationRoleMenu({
	name,
	role,
	disabled,
	onlyAdmin,
	onChoose,
}: OperationRoleMenuProps) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				aria-label={t('operationMembers.roleOf', {
					name,
					role: t(`operationMembers.role.${role}`),
				})}
				disabled={disabled}
				className={cn(
					operationRoleSelectClass(role),
					'inline-flex items-center gap-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed',
				)}
			>
				{t(`operationMembers.role.${role}`)}
				{!disabled && <ChevronDown className="size-3.5" aria-hidden="true" />}
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-72">
				{onlyAdmin && (
					<p className="m-1 rounded-md bg-amber-500/15 px-3 py-2 text-sm text-amber-900 dark:text-amber-200">
						{t('operationMembers.onlyAdmin')}
					</p>
				)}
				<DropdownMenuRadioGroup
					value={role}
					onValueChange={(value) => onChoose(operationRoleSchema.parse(value))}
				>
					{OPERATION_ROLE_ORDER.map((option) => (
						<DropdownMenuRadioItem
							key={option}
							value={option}
							disabled={onlyAdmin && option !== 'ADMIN'}
							className={ITEM_CLASS}
						>
							<span className="flex flex-col">
								<span className="font-medium">{t(`operationMembers.role.${option}`)}</span>
								<span className="text-xs text-muted-foreground">
									{t(`operationMembers.rolesHint.${option}`)}
								</span>
							</span>
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	)
}

function ConfirmRoleDialog({
	name,
	role,
	onConfirm,
	onCancel,
}: {
	name: string
	role: OperationRole | null
	onConfirm: () => void
	onCancel: () => void
}) {
	const { t } = useTranslation()
	const giving = role === 'ADMIN'
	const roleLabel = role ? t(`operationMembers.role.${role}`) : ''
	return (
		<AlertDialog open={role !== null} onOpenChange={(open) => !open && onCancel()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{giving
							? t('operationMembers.confirmAdmin.title', { name })
							: t('operationMembers.confirmLeaveAdmin.title', { role: roleLabel })}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{giving
							? t('operationMembers.confirmAdmin.body', { name })
							: t('operationMembers.confirmLeaveAdmin.body')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction onClick={onConfirm}>
						{giving
							? t('operationMembers.confirmAdmin.action')
							: t('operationMembers.confirmLeaveAdmin.action', { role: roleLabel })}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

// The Rôle cell of the Participants table: the menu, its confirmation and « Enregistré ».
// A refusal (the only Admin) reaches the global toast with its reason.
export function MemberRoleMenu({
	operationId,
	member,
	isSelf,
	onlyAdmin,
}: {
	operationId: string
	member: MemberRow
	isSelf: boolean
	onlyAdmin: boolean
}) {
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(trpc.operationMember.list.queryKey({ operationId }))
	const updateRole = useMutation(
		trpc.operationMember.updateRole.mutationOptions({ onSuccess: invalidate }),
	)
	const save = useSettingSave()
	const [pending, setPending] = useState<OperationRole | null>(null)

	const apply = (role: OperationRole) => {
		setPending(null)
		void save.run(() => updateRole.mutateAsync({ operationId, userId: member.userId, role }))
	}
	const choose = (role: OperationRole) => {
		if (role === member.role) return
		if (needsRoleConfirmation(member.role, role, isSelf)) setPending(role)
		else apply(role)
	}

	return (
		<span className="inline-flex items-center gap-2">
			<OperationRoleMenu
				name={member.userName}
				role={member.role}
				disabled={updateRole.isPending}
				onlyAdmin={onlyAdmin}
				onChoose={choose}
			/>
			<SavedIndicator state={save.state.kind === 'saved' ? save.state : { kind: 'idle' }} />
			<ConfirmRoleDialog
				name={member.userName}
				role={pending}
				onConfirm={() => pending && apply(pending)}
				onCancel={() => setPending(null)}
			/>
		</span>
	)
}
