import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CancelInvitationDialog } from '@/components/cancel-invitation-dialog'
import { EntityGrid } from '@/components/entity-grid'
import { FieldAppInstallLink } from '@/components/field-app-install-link'
import { PageTitle } from '@/components/page-title'
import { RoleBadge } from '@/components/role-badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { UnderlineTabsList, UnderlineTabsTrigger } from '@/components/underline-tabs'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'
import { InviteMenu } from './invite-menu'
import { MembersTable } from './members-table'

type InvitationRow = RouterOutputs['organizationInvitation']['list'][number]
type PeopleTab = 'people' | 'invitations'

function PendingInvitationCard({
	invitation,
	organizationId,
	disabled,
}: {
	invitation: InvitationRow
	organizationId: string
	disabled: boolean
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [confirmingCancel, setConfirmingCancel] = useState(false)

	const invalidateList = () =>
		queryClient.invalidateQueries({
			queryKey: trpc.organizationInvitation.list.queryKey({ organizationId }),
		})

	const resend = useMutation(
		trpc.organizationInvitation.resend.mutationOptions({ onSuccess: invalidateList }),
	)
	const cancel = useMutation(
		trpc.organizationInvitation.cancel.mutationOptions({
			onSuccess: () => {
				invalidateList()
				setConfirmingCancel(false)
			},
		}),
	)

	const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' })
	const sentAt = dateFormat.format(new Date(invitation.createdAt))
	const expiresAt = dateFormat.format(new Date(invitation.expiresAt))

	return (
		<Card>
			<CardHeader>
				<CardTitle>{invitation.email}</CardTitle>
			</CardHeader>
			<CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
				<div className="flex items-center gap-2">
					<span>{t('organizationMembers.pending')}</span>
					<RoleBadge role={invitation.role} />
				</div>
				<div>{t('organizationMembers.sentAt', { date: sentAt })}</div>
				<div>{t('organizationMembers.expiresAt', { date: expiresAt })}</div>
			</CardContent>
			<CardFooter className="flex items-center gap-2">
				<Button
					size="sm"
					variant="outline"
					disabled={disabled || resend.isPending}
					onClick={() => resend.mutate({ id: invitation.id })}
				>
					{t('organizationMembers.resend')}
				</Button>
				<Button
					size="sm"
					variant="ghost"
					disabled={disabled || cancel.isPending}
					onClick={() => setConfirmingCancel(true)}
				>
					{t('organizationMembers.cancelInvitation')}
				</Button>
			</CardFooter>
			<CancelInvitationDialog
				open={confirmingCancel}
				onOpenChange={setConfirmingCancel}
				email={invitation.email}
				isPending={cancel.isPending}
				onConfirm={() => cancel.mutate({ id: invitation.id })}
			/>
		</Card>
	)
}

// "Personnes", the Organization's accounts (design-refs/1602, org-02).
export function MembersPanel({
	organizationId,
	currentUserId,
	canManage,
	isAdmin,
}: {
	organizationId: string
	currentUserId: string | undefined
	isAdmin: boolean
	// Admin or Editor: may invite. Role changes, removal and sessions are Admin-only.
	canManage: boolean
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data: members } = useQuery(trpc.organizationMember.list.queryOptions({ organizationId }))
	const { data: invitations } = useQuery(
		trpc.organizationInvitation.list.queryOptions({ organizationId }, { enabled: canManage }),
	)
	const [tab, setTab] = useState<PeopleTab>('people')

	return (
		<div className="flex flex-col gap-5">
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex flex-col gap-1">
					<PageTitle title={t('organizationMembers.title')} />
					<p className="text-sm text-muted-foreground">{t('organizationMembers.description')}</p>
				</div>
				<InviteMenu
					organizationId={organizationId}
					canInvite={canManage}
					isAdmin={isAdmin}
					onInvited={() => setTab('invitations')}
				/>
			</div>

			<Tabs value={tab} onValueChange={(value) => setTab(value as PeopleTab)} className="gap-4">
				<UnderlineTabsList>
					<UnderlineTabsTrigger value="people" count={members?.length ?? 0}>
						{t('organizationMembers.tabPeople')}
					</UnderlineTabsTrigger>
					<UnderlineTabsTrigger value="invitations" count={invitations?.length ?? 0}>
						{t('organizationMembers.tabInvitations')}
					</UnderlineTabsTrigger>
				</UnderlineTabsList>
				<TabsContent value="people">
					{members && (
						<MembersTable
							members={members}
							organizationId={organizationId}
							currentUserId={currentUserId}
							isAdmin={isAdmin}
						/>
					)}
				</TabsContent>
				<TabsContent value="invitations" className="flex flex-col gap-3">
					{/* The field app's install link, where people are brought in. */}
					<FieldAppInstallLink />
					<EntityGrid
						items={invitations}
						isLoading={false}
						loadingText=""
						emptyText={t('organizationMembers.noInvitations')}
						renderItem={(invitation) => (
							<PendingInvitationCard
								invitation={invitation}
								organizationId={organizationId}
								disabled={!canManage}
							/>
						)}
					/>
				</TabsContent>
			</Tabs>
		</div>
	)
}
