import { useMutation } from '@tanstack/react-query'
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
import { useTRPC } from '@/lib/trpc'

// « Déconnecter les autres »: every session but this one, after a confirmation that
// names what follows, as `RevokeSessionDialog` does for one.
export function RevokeOtherSessions({ onDone }: { onDone: () => void }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [open, setOpen] = useState(false)
	const revoke = useMutation(
		trpc.session.revokeOthersMine.mutationOptions({
			onSuccess: () => {
				onDone()
				setOpen(false)
			},
		}),
	)

	return (
		<>
			<Button variant="outline" size="sm" onClick={() => setOpen(true)}>
				{t('sessions.revokeOthers')}
			</Button>
			<AlertDialog open={open} onOpenChange={setOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t('sessions.revokeOthersConfirmTitle')}</AlertDialogTitle>
						<AlertDialogDescription>
							{t('sessions.revokeOthersConfirmDescription')}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
						<AlertDialogAction
							className={buttonVariants({ variant: 'destructive' })}
							disabled={revoke.isPending}
							onClick={(event) => {
								event.preventDefault()
								if (!revoke.isPending) revoke.mutate()
							}}
						>
							{t('sessions.revokeOthers')}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
