import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { MoreHorizontal, Plus, Power } from 'lucide-react'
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
import { PERMISSION_LABEL_KEYS } from '@/lib/application-permission-labels'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { AccessHeader } from './access-header'
import { GREEN, RED } from './admin-pills'
import { DeclareApplicationDialog } from './declare-application-dialog'

type Application = RouterOutputs['instanceApplication']['list'][number]
const key = 'instanceAdmin.applications'

// The Applications this instance knows, the QGIS plugin first. Since
// A table with ⋯ like the other lists; declaring opens a dialog, which shows the
// secret of a website Application once.
export function InstanceApplicationsPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const { data: applications, isLoading } = useQuery(trpc.instanceApplication.list.queryOptions())
	const [declaring, setDeclaring] = useState(false)
	const [disabling, setDisabling] = useState<Application | null>(null)

	const invalidate = () =>
		queryClient.invalidateQueries({ queryKey: trpc.instanceApplication.list.queryKey() })

	const setDisabled = useMutation(
		trpc.instanceApplication.setDisabled.mutationOptions({
			onSuccess: () => {
				setDisabling(null)
				invalidate()
			},
		}),
	)

	const columns: DataTableColumn<Application>[] = [
		{
			key: 'name',
			header: t(`${key}.columns.name`),
			cell: (row) => (
				<span className="flex flex-col">
					<span className="font-medium">{row.name}</span>
					<span className="font-mono text-xs text-muted-foreground">{row.clientId}</span>
				</span>
			),
		},
		{ key: 'kind', header: t(`${key}.kindLabel`), cell: (row) => t(`${key}.kinds.${row.kind}`) },
		{
			key: 'permissions',
			header: t(`${key}.permissionsLabel`),
			cell: (row) => row.permissions.map((value) => t(PERMISSION_LABEL_KEYS[value])).join(', '),
		},
		{
			key: 'state',
			header: t(`${key}.columns.state`),
			cell: (row) => (
				<Badge variant="outline" className={row.disabled ? RED : GREEN}>
					{t(row.disabled ? `${key}.disabledBadge` : `${key}.enabledBadge`)}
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
					<Button onClick={() => setDeclaring(true)}>
						<Plus aria-hidden />
						{t(`${key}.declareAction`)}
					</Button>
				}
			/>
			{isLoading ? (
				<p className="text-sm text-muted-foreground">{t(`${key}.loading`)}</p>
			) : (
				<DataTable
					columns={columns}
					rows={applications ?? []}
					rowKey={(row) => row.clientId}
					actions={(row) => (
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button
									variant="ghost"
									size="icon-xs"
									aria-label={t(`${key}.menuTrigger`, { name: row.name })}
								>
									<MoreHorizontal />
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuLabel>{row.name}</DropdownMenuLabel>
								{row.disabled ? (
									<DropdownMenuItem
										disabled={setDisabled.isPending}
										onSelect={() => setDisabled.mutate({ clientId: row.clientId, disabled: false })}
									>
										<Power aria-hidden />
										{t(`${key}.enableAction`)}
									</DropdownMenuItem>
								) : (
									<DropdownMenuItem variant="destructive" onSelect={() => setDisabling(row)}>
										<Power aria-hidden />
										{t(`${key}.disableAction`)}
									</DropdownMenuItem>
								)}
							</DropdownMenuContent>
						</DropdownMenu>
					)}
					actionsLabel={t('instanceAdmin.table.actions')}
				/>
			)}

			<DeclareApplicationDialog
				open={declaring}
				onOpenChange={setDeclaring}
				onDeclared={() => void invalidate()}
			/>

			<AlertDialog open={!!disabling} onOpenChange={(open) => !open && setDisabling(null)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							{t(`${key}.disableConfirmTitle`, { name: disabling?.name ?? '' })}
						</AlertDialogTitle>
						<AlertDialogDescription>
							{t(`${key}.disableConfirmDescription`, { name: disabling?.name ?? '' })}
						</AlertDialogDescription>
					</AlertDialogHeader>
					{setDisabled.isError ? (
						<p className="text-sm text-destructive">{t('common.mutationError')}</p>
					) : null}
					<AlertDialogFooter>
						<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
						<AlertDialogAction
							className={buttonVariants({ variant: 'destructive' })}
							disabled={setDisabled.isPending}
							onClick={(event) => {
								event.preventDefault()
								if (setDisabled.isPending || !disabling) return
								setDisabled.mutate({ clientId: disabling.clientId, disabled: true })
							}}
						>
							{t(`${key}.disableAction`)}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</section>
	)
}
