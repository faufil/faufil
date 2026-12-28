import { type OrganizationRole, organizationRoleSchema } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Info } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CreateEntityDialog } from '@/components/create-entity-dialog'
import { FormField } from '@/components/form-field'
import { HelpHint } from '@/components/ui/help-hint'
import { Select } from '@/components/ui/select'
import { useTRPC } from '@/lib/trpc'

// An Organization Admin brings one of the instance's Agents in, with
// an Organization Role. Removal and role changes reuse the members' own gestures.
// Opened from « Inviter > Un agent ».
export function AddAgentDialog({
	organizationId,
	open,
	onOpenChange: setOpen,
}: {
	organizationId: string
	open: boolean
	onOpenChange: (open: boolean) => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [agentUserId, setAgentUserId] = useState('')
	const [role, setRole] = useState<OrganizationRole>('MEMBER')

	const { data: available } = useQuery(
		trpc.organizationAgent.listAvailable.queryOptions({ organizationId }, { enabled: open }),
	)
	const add = useMutation(
		trpc.organizationAgent.add.mutationOptions({
			onSuccess: () => {
				setOpen(false)
				setAgentUserId('')
				queryClient.invalidateQueries({
					queryKey: trpc.organizationMember.list.queryKey({ organizationId }),
				})
			},
		}),
	)

	function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()
		if (agentUserId) add.mutate({ organizationId, agentUserId, role })
	}

	return (
		<CreateEntityDialog
			open={open}
			onOpenChange={setOpen}
			label={t('organizationMembers.agents.addTitle')}
			isSubmitting={add.isPending}
			onSubmit={onSubmit}
			showTrigger={false}
		>
			{available && available.length === 0 ? (
				<p className="text-sm text-muted-foreground">{t('organizationMembers.agents.none')}</p>
			) : (
				<>
					<FormField id="org-agent" label={t('organizationMembers.agents.agentLabel')}>
						<Select
							id="org-agent"
							required
							value={agentUserId}
							onChange={(e) => setAgentUserId(e.target.value)}
						>
							<option value="">{t('organizationMembers.agents.choose')}</option>
							{available?.map((agent) => (
								<option key={agent.id} value={agent.id}>
									{agent.name}
								</option>
							))}
						</Select>
					</FormField>
					<FormField id="org-agent-role" label={t('organizationMembers.agents.roleLabel')}>
						<Select
							id="org-agent-role"
							value={role}
							onChange={(e) => setRole(organizationRoleSchema.parse(e.target.value))}
						>
							<option value="ADMIN">{t('organizationMembers.role.ADMIN')}</option>
							<option value="EDITOR">{t('organizationMembers.role.EDITOR')}</option>
							<option value="MEMBER">{t('organizationMembers.role.MEMBER')}</option>
						</Select>
					</FormField>
					<p className="flex items-center gap-2 text-sm text-muted-foreground">
						<Info aria-hidden className="size-4 shrink-0" />
						{t('organizationMembers.agents.privacy')}
						<HelpHint i18nKey="organizationMembers.agents.privacyHelp" />
					</p>
					{add.isError && (
						<p role="alert" className="text-sm text-destructive">
							{t('organizationMembers.agents.error')}
						</p>
					)}
				</>
			)}
		</CreateEntityDialog>
	)
}
