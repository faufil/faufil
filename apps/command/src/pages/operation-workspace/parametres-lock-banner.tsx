import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { OperationStatusChangeDialog } from '@/components/operation-status-change-dialog'
import { Button } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

import { formatDate } from './operation-steps'
import { useAlertRespondersAccess, useSettingsAccess } from './parametres-access'
import type { ParametresSection } from './parametres-sections'
import { useOperationWorkspace } from './workspace-context'

const strong = { strong: <strong className="font-semibold" /> }

// The line at the top of the settings that says why they are read-only, with
// « Rouvrir l'Opération » for whoever may reopen it (an Operation Admin, never a closed
// `TRIAL` Operation). Reopening refreshes the Operation: the sections turn editable
// without a reload.
export function ParametresLockBanner({ section }: { section: ParametresSection }) {
	const { t, i18n } = useTranslation()
	const ws = useOperationWorkspace()
	const { lock } = useSettingsAccess(section)
	const editsResponders = useAlertRespondersAccess().canEdit && section === 'securite'
	if (!lock) return null

	const date = lock.kind === 'closed' ? formatDate(lock.closedAt, i18n.language) : null
	const canReopen =
		lock.kind === 'closed' &&
		ws.isOperationAdmin &&
		!ws.readOnly &&
		ws.organization?.tier !== 'TRIAL'

	return (
		<div
			role="note"
			className="flex max-w-5xl items-center gap-3 rounded-lg bg-muted px-5 py-3 text-sm"
		>
			<Lock aria-hidden="true" className="size-4 shrink-0" />
			<p className="min-w-0 flex-1">
				{lock.kind === 'closed' ? (
					<Trans
						i18nKey={`workspace.parametres.lock.${date ? 'closed' : 'closedNoDate'}`}
						values={{ date }}
						components={strong}
					/>
				) : (
					t(`workspace.parametres.lock.${editsResponders ? 'adminRest' : lock.needs}`)
				)}
			</p>
			{canReopen && <ReopenButton operationId={ws.operationId} />}
		</div>
	)
}

function ReopenButton({ operationId }: { operationId: string }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [confirming, setConfirming] = useState(false)
	const reopen = useMutation(
		trpc.operation.update.mutationOptions({
			onSuccess: () => {
				setConfirming(false)
				toast(t('operations.statusChangedToast.ACTIVE'))
				return queryClient.invalidateQueries({
					queryKey: trpc.operation.get.queryKey({ id: operationId }),
				})
			},
		}),
	)

	return (
		<>
			<Button variant="outline" className="bg-background" onClick={() => setConfirming(true)}>
				{t('workspace.parametres.lock.reopen')}
			</Button>
			<OperationStatusChangeDialog
				open={confirming}
				onOpenChange={setConfirming}
				transition={{ from: 'CLOSED', to: 'ACTIVE' }}
				isPending={reopen.isPending}
				onConfirm={() => reopen.mutate({ id: operationId, status: 'ACTIVE' })}
			/>
		</>
	)
}
