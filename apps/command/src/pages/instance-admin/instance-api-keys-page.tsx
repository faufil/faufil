import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, MoreHorizontal, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable } from '@/components/data-table'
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
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTRPC } from '@/lib/trpc'

import { AdminPageHeader } from './admin-page-header'
import { type ApiKey, apiKeyName, useApiKeyColumns } from './api-key-columns'
import { CreateApiKeyDialog } from './create-api-key-dialog'
import { EmptyWithAction } from './empty-with-action'

const key = 'instanceAdmin.apiKeys'

// Instance API keys. A table with ⋯; the clear key exists only in
// the creation response and shows once, in the creation dialog.
export function InstanceApiKeysPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { data: keys, isLoading } = useQuery(trpc.instanceApiKey.list.queryOptions())
	const [creating, setCreating] = useState(false)
	const [revoking, setRevoking] = useState<ApiKey | null>(null)

	const invalidate = () =>
		queryClient.invalidateQueries({ queryKey: trpc.instanceApiKey.list.queryKey() })
	const revoke = useMutation(
		trpc.instanceApiKey.revoke.mutationOptions({
			onSuccess: () => {
				setRevoking(null)
				invalidate()
			},
		}),
	)

	const columns = useApiKeyColumns()

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader
				title={t('instanceAdmin.nav.apiKeys')}
				count={keys?.filter((row) => !row.revoked).length}
				help={`${key}.help`}
				action={
					<Button onClick={() => setCreating(true)}>
						<Plus aria-hidden />
						{t(`${key}.createAction`)}
					</Button>
				}
			/>
			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={keys ?? []}
					rowKey={(row) => row.id}
					empty={
						<EmptyWithAction
							text={t(`${key}.empty`)}
							action={t(`${key}.createAction`)}
							onAction={() => setCreating(true)}
						/>
					}
					actions={(row) =>
						row.revoked ? null : (
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button
										variant="ghost"
										size="icon-xs"
										aria-label={t(`${key}.menuTrigger`, { name: apiKeyName(t, row) })}
									>
										<MoreHorizontal />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuLabel>{apiKeyName(t, row)}</DropdownMenuLabel>
									<DropdownMenuItem variant="destructive" onSelect={() => setRevoking(row)}>
										<Ban aria-hidden />
										{t(`${key}.revokeAction`)}
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						)
					}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}

			<CreateApiKeyDialog
				open={creating}
				onOpenChange={setCreating}
				onCreated={() => void invalidate()}
			/>

			<AlertDialog open={!!revoking} onOpenChange={(open) => !open && setRevoking(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t(`${key}.revokeConfirmTitle`, { name: revoking ? apiKeyName(t, revoking) : '' })}
						</AlertDialogTitle>
						<AlertDialogDescription>{t(`${key}.revokeConfirmDescription`)}</AlertDialogDescription>
					</AlertDialogHeader>
					{revoke.isError ? (
						<p className="text-sm text-destructive">{t('common.mutationError')}</p>
					) : null}
					<AlertDialogFooter>
						<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
						<AlertDialogAction
							className={buttonVariants({ variant: 'destructive' })}
							disabled={revoke.isPending}
							onClick={(event) => {
								event.preventDefault()
								if (!revoke.isPending && revoking) revoke.mutate({ id: revoking.id })
							}}
						>
							{t(`${key}.revokeAction`)}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	)
}
