import { createOrganizationInvitationInputSchema } from '@faufil/domain'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Bot, ChevronDown, UserPlus } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { FormField } from '@/components/form-field'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { useCreateEntityDialog } from '@/hooks/use-create-entity-dialog'
import { useTRPC } from '@/lib/trpc'
import { AddAgentDialog } from './add-agent-dialog'

type InviteTarget = 'person' | 'agent' | null

function InviteMemberDialog({
	organizationId,
	open,
	onOpenChange,
	onInvited,
}: {
	organizationId: string
	open: boolean
	onOpenChange: (open: boolean) => void
	onInvited: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const createInvitation = useMutation(
		trpc.organizationInvitation.create.mutationOptions({
			onSuccess: () => {
				onInvited()
				return queryClient.invalidateQueries({
					queryKey: trpc.organizationInvitation.list.queryKey({ organizationId }),
				})
			},
		}),
	)

	const { register, errors, isSubmitting, onSubmit } = useCreateEntityDialog({
		schema: createOrganizationInvitationInputSchema,
		defaultValues: { organizationId, role: 'MEMBER' },
		mutation: createInvitation,
		open,
		onOpenChange,
	})

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={onOpenChange}
			label={t('organizationMembers.invite')}
			isSubmitting={isSubmitting}
			onSubmit={onSubmit}
			showTrigger={false}
		>
			<input type="hidden" {...register('organizationId')} />
			<FormField
				id="org-invite-email"
				label={t('organizationMembers.inviteEmail')}
				error={errors.email?.message}
			>
				<Input id="org-invite-email" type="email" {...register('email')} />
			</FormField>
			<FormField id="org-invite-role" label={t('organizationMembers.inviteRole')}>
				<Select id="org-invite-role" {...register('role')}>
					<option value="ADMIN">{t('organizationMembers.role.ADMIN')}</option>
					<option value="EDITOR">{t('organizationMembers.role.EDITOR')}</option>
					<option value="MEMBER">{t('organizationMembers.role.MEMBER')}</option>
				</Select>
			</FormField>
		</CreateEntityDialog>
	)
}

function InviteMenuItem({
	icon,
	label,
	hint,
	onSelect,
}: {
	icon: ReactNode
	label: string
	hint: string
	onSelect: () => void
}) {
	return (
		<DropdownMenuItem className="items-start gap-3 py-2" onSelect={onSelect}>
			{icon}
			<span className="flex flex-col">
				<span>{label}</span>
				<span className="text-xs text-muted-foreground">{hint}</span>
			</span>
		</DropdownMenuItem>
	)
}

// Personnes' single « Inviter »: a person by e-mail, or one of the instance's Agents.
export function InviteMenu({
	organizationId,
	canInvite,
	isAdmin,
	onInvited,
}: {
	organizationId: string
	// Admin or Editor.
	canInvite: boolean
	// Admin only for an Agent: an Editor cannot bring one in.
	isAdmin: boolean
	onInvited: () => void
}) {
	const { t } = useTranslation()
	const [dialog, setDialog] = useState<InviteTarget>(null)
	const onOpenChange = (open: boolean) => !open && setDialog(null)

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button disabled={!canInvite}>
						<UserPlus />
						{t('organizationMembers.invite')}
						<ChevronDown aria-hidden />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-64">
					<InviteMenuItem
						icon={<UserPlus className="mt-0.5" />}
						label={t('organizationMembers.inviteMenu.person')}
						hint={t('organizationMembers.inviteMenu.personHint')}
						onSelect={() => setDialog('person')}
					/>
					{isAdmin && (
						<InviteMenuItem
							icon={<Bot className="mt-0.5" />}
							label={t('organizationMembers.inviteMenu.agent')}
							hint={t('organizationMembers.inviteMenu.agentHint')}
							onSelect={() => setDialog('agent')}
						/>
					)}
				</DropdownMenuContent>
			</DropdownMenu>
			<InviteMemberDialog
				organizationId={organizationId}
				open={dialog === 'person'}
				onOpenChange={onOpenChange}
				onInvited={onInvited}
			/>
			{isAdmin && (
				<AddAgentDialog
					organizationId={organizationId}
					open={dialog === 'agent'}
					onOpenChange={onOpenChange}
				/>
			)}
		</>
	)
}
