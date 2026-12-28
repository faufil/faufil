import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { PERMISSION_LABEL_KEYS } from '@/lib/application-permission-labels'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

type AuthorizedApplication = RouterOutputs['application']['listMine'][number]

// The Applications the person let act with their account. Retiring one
// deletes the accord and every token (`application.revoke`): it is refused from its next
// call. Nothing shows while the list is empty.
export function AuthorizedApplicationsSection() {
	const { t, i18n } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { data: applications } = useQuery(trpc.application.listMine.queryOptions())
	const [revoking, setRevoking] = useState<AuthorizedApplication | null>(null)

	const revoke = useMutation(
		trpc.application.revoke.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.application.listMine.queryKey() })
				setRevoking(null)
			},
		}),
	)

	if (!applications?.length) return null

	const date = (value: Date | string) => new Date(value).toLocaleDateString(i18n.language)

	return (
		<Card>
			<CardHeader>
				<CardTitle>{t('authorizedApplications.title')}</CardTitle>
			</CardHeader>
			<CardContent>
				<ul className="flex flex-col divide-y rounded-lg border">
					{applications.map((application) => (
						<li
							key={application.clientId}
							className="flex flex-wrap items-center justify-between gap-3 p-3"
						>
							<div className="min-w-0 flex-1">
								<div className="truncate font-medium">{application.name}</div>
								<div className="text-sm text-muted-foreground">
									{application.permissions
										.map((permission) => t(PERMISSION_LABEL_KEYS[permission]))
										.join(', ')}
								</div>
								<div className="text-sm text-muted-foreground">
									{t('authorizedApplications.authorizedAt', {
										date: date(application.authorizedAt),
									})}
									{' · '}
									{application.lastUsedAt
										? t('authorizedApplications.lastUsedAt', {
												date: date(application.lastUsedAt),
											})
										: t('authorizedApplications.neverUsed')}
								</div>
							</div>
							<Button
								variant="outline"
								size="sm"
								disabled={revoke.isPending}
								onClick={() => setRevoking(application)}
							>
								{t('authorizedApplications.revokeAction')}
							</Button>
						</li>
					))}
				</ul>
			</CardContent>
			<AlertDialog open={!!revoking} onOpenChange={(open) => !open && setRevoking(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t('authorizedApplications.revokeConfirmTitle', { name: revoking?.name ?? '' })}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t('authorizedApplications.revokeConfirmDescription', {
								name: revoking?.name ?? '',
							})}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
						<AlertDialogAction
							className={buttonVariants({ variant: 'destructive' })}
							disabled={revoke.isPending}
							onClick={(event) => {
								event.preventDefault()
								if (revoking && !revoke.isPending) revoke.mutate({ clientId: revoking.clientId })
							}}
						>
							{t('authorizedApplications.revokeAction')}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</Card>
	)
}
