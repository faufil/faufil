import { useBlocker } from '@tanstack/react-router'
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

// Nothing typed in a side editor is lost without a confirmation: `guard` runs
// an action that would drop the edit (pick another row, close) only once confirmed, and
// leaving the page asks the same question. A change of search params alone (the map
// camera) is not leaving. `dialog` is to be rendered by the caller.
export function useDiscardGuard(dirty: boolean, name: string | undefined) {
	const { t } = useTranslation()
	const [pending, setPending] = useState<(() => void) | null>(null)
	const blocker = useBlocker({
		shouldBlockFn: ({ current, next }) => dirty && current.pathname !== next.pathname,
		enableBeforeUnload: dirty,
		withResolver: true,
	})

	function guard(action: () => void) {
		if (dirty) setPending(() => action)
		else action()
	}
	function cancel() {
		setPending(null)
		blocker.reset?.()
	}
	function confirm() {
		setPending(null)
		if (blocker.status === 'blocked') blocker.proceed()
		else pending?.()
	}

	const dialog = (
		<AlertDialog
			open={pending !== null || blocker.status === 'blocked'}
			onOpenChange={(open) => !open && cancel()}
		>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{t('workspace.parametres.types.discard.title')}</AlertDialogTitle>
					<AlertDialogDescription>
						{t('workspace.parametres.types.discard.body', { name })}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{t('workspace.parametres.types.discard.cancel')}</AlertDialogCancel>
					<AlertDialogAction onClick={confirm}>
						{t('workspace.parametres.types.discard.confirm')}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	)
	return { guard, dialog }
}
