import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, MoreHorizontal, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DataTable, type DataTableColumn } from '@/components/data-table'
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
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { AccessHeader } from './access-header'
import { GREEN, RED, formatAgo } from './admin-pills'
import { CreateApiKeyDialog, permissionLabelKey } from './create-api-key-dialog'

type ApiKey = RouterOutputs['instanceApiKey']['list'][number]
const key = 'instanceAdmin.apiKeys'

// Instance API keys. A table with ⋯; the clear key exists only in
// the creation response and shows once, in the creation dialog.
export function InstanceApiKeysPage() {
	const { t, i18n } = useTranslation()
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

	const columns: DataTableColumn<ApiKey>[] = [
		{
			key: 'name',
			header: t(`${key}.columns.name`),
			cell: (row) => (
				<span className="flex flex-col">
					<span className="font-medium">{row.name ?? row.id}</span>
					<span className="text-xs text-muted-foreground">
						{t(`${key}.createdBy`, {
							name: row.ownerEmail ?? row.ownerUserId,
							date: new Date(row.createdAt).toLocaleDateString(i18n.language),
						})}
					</span>
				</span>
			),
		},
		{
			key: 'start',
			header: t(`${key}.columns.key`),
			cell: (row) => (row.start ? <span className="font-mono">{row.start}…</span> : null),
		},
		{
			key: 'permission',
			header: t(`${key}.permissionLabel`),
			cell: (row) => row.permissions.map((value) => t(permissionLabelKey(value))).join(', '),
		},
		{
			key: 'expires',
			header: t(`${key}.expiresColumn`),
			cell: (row) => (
				<span className="flex flex-col">
					<span>
						{row.expiresAt
							? t(`${key}.expiresOn`, {
									date: new Date(row.expiresAt).toLocaleDateString(i18n.language),
								})
							: t(`${key}.neverExpires`)}
					</span>
					<span className="text-xs text-muted-foreground">
						{row.rateLimitPerHour === null
							? t(`${key}.unlimited`)
							: t(`${key}.perHour`, { count: row.rateLimitPerHour })}
					</span>
				</span>
			),
		},
		{
			key: 'lastUsed',
			header: t(`${key}.columns.lastUsed`),
			cell: (row) => formatAgo(t, row.lastUsedAt, `${key}.neverUsed`),
		},
		{
			key: 'state',
			header: t(`${key}.columns.state`),
			cell: (row) => (
				<Badge variant="outline" className={row.revoked ? RED : GREEN}>
					{t(row.revoked ? `${key}.revokedBadge` : `${key}.activeBadge`)}
				</Badge>
			),
		},
	]

	return (
		<section className="flex flex-col gap-4">
			<AccessHeader
				title={t(`${key}.title`)}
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
					empty={t(`${key}.empty`)}
					actions={(row) =>
						row.revoked ? null : (
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button
										variant="ghost"
										size="icon-xs"
										aria-label={t(`${key}.menuTrigger`, { name: row.name ?? row.id })}
									>
										<MoreHorizontal />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="end">
									<DropdownMenuLabel>{row.name ?? row.id}</DropdownMenuLabel>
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
							{t(`${key}.revokeConfirmTitle`, { name: revoking?.name ?? revoking?.id ?? '' })}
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
