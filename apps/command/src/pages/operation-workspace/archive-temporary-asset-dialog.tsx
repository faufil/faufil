import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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
import { useTRPC } from '@/lib/trpc'

// The "archive or keep" prompt shown after a manual reassignment or an
// approved Asset Change Request leaves a `temporary` Moyen that carries History.
// The server never deletes such a Moyen (a cascade would destroy its retained
// positions/missions); it only *suggests* archiving here. "Garder" leaves it in
// place, untouched. `candidate` non-null both opens the dialog and carries the
// Moyen to act on.
export interface ArchiveTemporaryAssetCandidate {
	assetId: string
	assetName: string
}

export function ArchiveTemporaryAssetDialog({
	candidate,
	operationId,
	onClose,
}: {
	candidate: ArchiveTemporaryAssetCandidate | null
	operationId: string
	onClose: () => void
}) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()

	const archive = useMutation(
		trpc.asset.archive.mutationOptions({
			onSuccess: () => {
				queryClient.invalidateQueries({ queryKey: trpc.asset.list.queryKey({ operationId }) })
				toast.success(t('workspace.archiveTemporaryAsset.archived'))
				onClose()
			},
		}),
	)

	return (
		<AlertDialog open={candidate !== null} onOpenChange={(open) => !open && onClose()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('workspace.archiveTemporaryAsset.title')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.archiveTemporaryAsset.description', { name: candidate?.assetName ?? '' })}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel disabled={archive.isPending}>
						{t('workspace.archiveTemporaryAsset.keep')}
					</AlertDialogCancel>
					<AlertDialogAction
						disabled={archive.isPending}
						onClick={(event) => {
							// Keep the dialog mounted until the mutation resolves (onSuccess closes it).
							event.preventDefault()
							if (candidate) archive.mutate({ id: candidate.assetId })
						}}
					>
						{t('workspace.archiveTemporaryAsset.archive')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
}
