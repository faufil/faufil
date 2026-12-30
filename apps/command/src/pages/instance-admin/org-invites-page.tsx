import type { OrganizationProvisioningInviteStatus } from '@faufil/domain'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useNavigate } from '@tanstack/react-router'
import { TRPCClientError } from '@trpc/client'
import { MoreHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { DataTable } from '@/components/data-table'
import { FilterBar } from '@/components/filter-bar'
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
import { Button, buttonVariants } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTRPC } from '@/lib/trpc'
import { useShowMore } from '@/lib/use-show-more'

import { AdminPageHeader } from './admin-page-header'
import { InviteOrganizationAction } from './invite-organization-action'
import { type Invite, useInviteColumns } from './org-invite-columns'
import { OrgInviteDialog } from './org-invite-dialog'

const routeApi = getRouteApi('/app-layout/instance-admin/organizations/invitations')
const STATUSES = [
	'pending',
	'expired',
	'used',
	'revoked',
] as const satisfies readonly OrganizationProvisioningInviteStatus[]
const key = 'instanceAdmin.orgInvites'

function errorMessageKey(error: unknown): string {
	const code = error instanceof TRPCClientError ? error.data?.code : undefined
	if (code === 'NOT_FOUND') return `${key}.errorNotFound`
	if (code === 'FORBIDDEN') return 'common.insufficientRole'
	return 'common.mutationError'
}

// (mockup admin-04) — the provisioning invitations, list first: one chip per
// state with its count, and « Inviter une Organisation » opens its window
// (`?create=true`, from the header button or the « À traiter » card).
export function OrgInvitesPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const navigate = useNavigate()
	const { create, email, tier } = routeApi.useSearch()
	const [status, setStatus] = useState<OrganizationProvisioningInviteStatus | null>(null)
	const columns = useInviteColumns()
	const { data: invites, isLoading } = useQuery(
		trpc.organizationProvisioningInvite.list.queryOptions(),
	)

	const all = invites ?? []
	const rows = status ? all.filter((invite) => invite.status === status) : all
	const shown = useShowMore(rows)
	const countOf = (value: OrganizationProvisioningInviteStatus) =>
		all.filter((invite) => invite.status === value).length

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader
				title={t('instanceAdmin.nav.invitations')}
				action={<InviteOrganizationAction />}
			/>
			<FilterBar
				chipsLabel={t(`${key}.statusFilterLabel`)}
				chips={[
					{
						key: 'all',
						label: t(`${key}.all`),
						count: all.length,
						active: status === null,
						onSelect: () => setStatus(null),
					},
					// « Révoquées » only once there is one: the mockup lists the three others.
					...STATUSES.filter((value) => value !== 'revoked' || countOf(value) > 0).map((value) => ({
						key: value,
						label: t(`${key}.statusChip.${value}`),
						count: countOf(value),
						active: status === value,
						onSelect: () => setStatus(value),
					})),
				]}
			/>

			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={shown.visible}
					rowKey={(invite) => invite.id}
					empty={t(`${key}.empty`)}
					actions={(invite) => <InviteMenu invite={invite} />}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}

			{shown.hasMore && (
				<Button variant="outline" size="sm" className="self-center" onClick={shown.showMore}>
					{t('instanceAdmin.table.showMore')}
				</Button>
			)}

			<OrgInviteDialog
				open={create === true}
				onOpenChange={(open) =>
					navigate({
						to: '.',
						search: open ? (prev) => ({ ...prev, create: true }) : {},
						replace: true,
					})
				}
				defaultEmail={email}
				defaultTier={tier}
			/>
		</section>
	)
}

function InviteMenu({ invite }: { invite: Invite }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [revoking, setRevoking] = useState(false)
	const pending = invite.status === 'pending'
	const revoke = useMutation(
		trpc.organizationProvisioningInvite.revoke.mutationOptions({
			onSuccess: () => {
				setRevoking(false)
				void queryClient.invalidateQueries({
					queryKey: trpc.organizationProvisioningInvite.list.queryKey(),
				})
			},
		}),
	)

	function copyLink() {
		const url = `${window.location.origin}/org-invite/${invite.id}`
		void navigator.clipboard.writeText(url).then(() => toast(t(`${key}.linkCopied`)))
	}

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label={t(`${key}.menu.trigger`, { email: invite.email })}
					>
						<MoreHorizontal />
					</Button>
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end">
					<DropdownMenuItem disabled={!pending} onSelect={copyLink}>
						{t(`${key}.menu.copyLink`)}
					</DropdownMenuItem>
					<DropdownMenuItem
						disabled={!pending}
						onSelect={() => {
							revoke.reset()
							setRevoking(true)
						}}
					>
						{t(`${key}.menu.revoke`)}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			<AlertDialog open={revoking} onOpenChange={setRevoking}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t(`${key}.revokeConfirmTitle`)}</AlertDialogTitle>
						<AlertDialogDescription>{t(`${key}.revokeConfirmDescription`)}</AlertDialogDescription>
					</AlertDialogHeader>
					{revoke.isError && (
						<p role="alert" className="text-sm text-destructive">
							{t(errorMessageKey(revoke.error))}
						</p>
					)}
					<AlertDialogFooter>
						<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
						<AlertDialogAction
							className={buttonVariants({ variant: 'destructive' })}
							disabled={revoke.isPending}
							onClick={(event) => {
								event.preventDefault()
								revoke.mutate({ id: invite.id })
							}}
						>
							{t(`${key}.menu.revoke`)}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
