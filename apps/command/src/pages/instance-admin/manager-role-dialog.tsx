import { useMutation, useQueryClient } from '@tanstack/react-query'
import { TRPCClientError } from '@trpc/client'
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
import { buttonVariants } from '@/components/ui/button'
import { useTRPC } from '@/lib/trpc'

export type ManagerRoleTarget = { userId: string; name: string; isInstanceManager: boolean }

const key = 'instanceAdmin.managers'

// The server's refusal, said in words. BAD_REQUEST is the last-manager rail on a
// removal and the « never an Agent » rule on a naming.
function errorKey(error: unknown, granting: boolean): string {
	const code = error instanceof TRPCClientError ? error.data?.code : undefined
	if (code === 'BAD_REQUEST') return granting ? `${key}.errorAgent` : `${key}.errorLastManager`
	if (code === 'CONFLICT') return `${key}.errorAlready`
	if (code === 'NOT_FOUND') return granting ? `${key}.errorNotFound` : `${key}.errorNotManager`
	if (code === 'FORBIDDEN') return 'common.insufficientRole'
	return 'common.mutationError'
}

// « Nommer » or « Retirer » Gestionnaire d'instance, from a user's ⋯ menu or
// fiche, always behind a confirmation. The removal of the last one is refused by the
// server; the refusal shows inside the window, which covers the page while open.
export function useManagerRoleDialog() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const [target, setTarget] = useState<ManagerRoleTarget | null>(null)
	const [error, setError] = useState<string | null>(null)
	const granting = !target?.isInstanceManager

	function close() {
		setTarget(null)
		setError(null)
	}
	const onSuccess = () => {
		close()
		void queryClient.invalidateQueries({ queryKey: trpc.instanceAdmin.listUsers.pathKey() })
		void queryClient.invalidateQueries({ queryKey: trpc.instanceAdmin.getUser.pathKey() })
	}
	const grant = useMutation(
		trpc.instanceAdmin.grant.mutationOptions({
			onSuccess,
			onError: (cause) => setError(errorKey(cause, true)),
		}),
	)
	const revoke = useMutation(
		trpc.instanceAdmin.revoke.mutationOptions({
			onSuccess,
			onError: (cause) => setError(errorKey(cause, false)),
		}),
	)
	const pending = grant.isPending || revoke.isPending

	const dialog = (
		<AlertDialog open={!!target} onOpenChange={(open) => !open && close()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>
						{t(granting ? `${key}.grantConfirmTitle` : `${key}.revokeConfirmTitle`, {
							name: target?.name ?? '',
						})}
					</AlertDialogTitle>
					<AlertDialogDescription>
						{t(granting ? `${key}.grantConfirmDescription` : `${key}.revokeConfirmDescription`)}
					</AlertDialogDescription>
				</AlertDialogHeader>
				{error && <p className="text-sm text-destructive">{t(error)}</p>}
				<AlertDialogFooter>
					<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
					<AlertDialogAction
						className={granting ? undefined : buttonVariants({ variant: 'destructive' })}
						disabled={pending}
						// Kept open on click so a refusal stays readable; success closes it.
						onClick={(event) => {
							event.preventDefault()
							if (pending || !target) return
							setError(null)
							if (granting) grant.mutate({ userId: target.userId })
							else revoke.mutate({ userId: target.userId })
						}}
					>
						{t(granting ? `${key}.grantConfirm` : `${key}.revokeConfirm`)}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)

	return { open: setTarget, dialog }
}
