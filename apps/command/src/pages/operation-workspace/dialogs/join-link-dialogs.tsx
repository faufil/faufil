import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MutationErrorText } from '@/components/mutation-error-text'
import { OperationRoleBadge } from '@/components/operation-role-badge'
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
import { useInvalidateOnSuccess } from '@/hooks/use-invalidate-on-success'
import { guardOpenChangeWhilePending } from '@/lib/dialog-pending-guard'
import { useTRPC } from '@/lib/trpc'

import { joinLinkMeta } from './join-link-meta'
import { JoinLinkReadyDialog } from './join-link-ready-dialog'
import type { JoinLinkRow } from './rows'

function RevokeJoinLinkDialog({
	link,
	onOpenChange,
	onConfirm,
	isPending,
	error,
}: {
	link: JoinLinkRow | null
	onOpenChange: (open: boolean) => void
	onConfirm: () => void
	isPending: boolean
	error?: unknown
}) {
	const { t } = useTranslation()

	return (
		<AlertDialog open={!!link} onOpenChange={guardOpenChangeWhilePending(isPending, onOpenChange)}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('operationJoinLinks.revokeConfirmTitle')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('operationJoinLinks.revokeConfirmDescription')}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<MutationErrorText error={error} />
				<AlertDialogFooter>
					<AlertDialogCancel disabled={isPending}>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={buttonVariants({ variant: 'destructive' })}
						disabled={isPending}
						// Same dismiss-guard + error display as ConfirmDeleteDialog.
						onClick={(event) => {
							event.preventDefault()
							if (isPending) return
							onConfirm()
						}}
					>
						{t('operationJoinLinks.revoke')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}

export function ActiveJoinLinkRow({
	link,
	organizationName,
	canManage,
}: {
	link: JoinLinkRow
	organizationName: string | null
	canManage: boolean
}) {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const invalidate = useInvalidateOnSuccess(
		trpc.operationJoinLink.list.queryKey({ operationId: link.operationId }),
	)
	const [showQr, setShowQr] = useState(false)
	const [revoking, setRevoking] = useState(false)

	const revoke = useMutation(
		trpc.operationJoinLink.revoke.mutationOptions({
			onSuccess: () => {
				invalidate()
				setRevoking(false)
			},
		}),
	)

	return (
		<>
			<div className="flex flex-col gap-1">
				<div className="flex items-center gap-2">
					<OperationRoleBadge role={link.role} />
					<span className="text-sm">{organizationName ?? '—'}</span>
					{link.attachToOrganization && (
						<span className="text-xs text-muted-foreground">
							{t('operationJoinLinks.attachToOrganization')}
						</span>
					)}
				</div>
				<span className="text-xs text-muted-foreground first-letter:uppercase">
					{joinLinkMeta(link, t, i18n.language)}
				</span>
			</div>
			<div className="flex items-center gap-2">
				<Button size="sm" variant="outline" onClick={() => setShowQr(true)}>
					{t('operationJoinLinks.showQr')}
				</Button>
				{canManage && (
					<Button size="sm" variant="outline" onClick={() => setRevoking(true)}>
						{t('operationJoinLinks.revoke')}
					</Button>
				)}
			</div>
			<JoinLinkReadyDialog
				link={showQr ? link : null}
				organizationName={organizationName}
				onOpenChange={(open) => !open && setShowQr(false)}
			/>
			<RevokeJoinLinkDialog
				link={revoking ? link : null}
				onOpenChange={(open) => !open && setRevoking(false)}
				onConfirm={() => revoke.mutate({ id: link.id })}
				isPending={revoke.isPending}
				error={revoke.error}
			/>
		</>
	)
}
