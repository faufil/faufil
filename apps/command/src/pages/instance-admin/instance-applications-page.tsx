import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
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
import { useTRPC } from '@/lib/trpc'

import { AdminPageHeader } from './admin-page-header'
import { type Application, ApplicationMenu, useApplicationColumns } from './application-columns'
import { DeclareApplicationDialog } from './declare-application-dialog'
import { EmptyWithAction } from './empty-with-action'

const key = 'instanceAdmin.applications'

// The Applications this instance knows, the QGIS plugin first. Declaring opens a dialog,
// which shows the secret of a website Application once.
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

	const columns = useApplicationColumns()

	return (
		<section className="flex flex-col gap-4">
			<AdminPageHeader
				title={t(`${key}.title`)}
				count={applications?.length}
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
					empty={
						<EmptyWithAction
							text={t(`${key}.empty`)}
							action={t(`${key}.declareAction`)}
							onAction={() => setDeclaring(true)}
						/>
					}
					actions={(row) => (
						<ApplicationMenu
							row={row}
							pending={setDisabled.isPending}
							onEnable={() => setDisabled.mutate({ clientId: row.clientId, disabled: false })}
							onDisable={() => setDisabling(row)}
						/>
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
