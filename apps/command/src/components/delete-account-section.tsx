import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AccountRow } from '@/components/account-section'
import { Alert } from '@/components/ui/alert'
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
import { Input } from '@/components/ui/input'
import { extractLastAdminOrganizations, isConfirmationArmed } from '@/lib/account-deletion'
import { authClient } from '@/lib/auth-client'
import { useTRPC } from '@/lib/trpc'

// self-service account deletion from the App PC, the twin of the Field
// flow over the same shared mutation. The rules are all server-side; this
// section's job is to make the consequences legible *before* the gesture, because there
// is nothing to undo after it.
//
// Friction in v1 is a plain confirmation, deliberately not a re-authentication.
// Typing the confirmation word is
// what arms the destructive button, so the action can't be reached by a stray click.
// A row of « Mes données »; the warnings open with the dialog, before anything is typed.
export function DeleteAccountSection() {
	const { t } = useTranslation()
	const errorId = useId()
	const trpc = useTRPC()
	const [open, setOpen] = useState(false)
	const [confirmation, setConfirmation] = useState('')
	const [error, setError] = useState<string | null>(null)
	// Refused because the caller is the last Admin somewhere.
	// A list to act on, not a failure to report, so the Organizations get named.
	const [blockingOrganizations, setBlockingOrganizations] = useState<string[] | null>(null)

	const expectedWord = t('profile.deleteAccountConfirmWord')
	const armed = isConfirmationArmed(confirmation, expectedWord)

	const deleteAccount = useMutation(
		trpc.account.deleteMyAccount.mutationOptions({
			onSuccess: async () => {
				// The account is gone server-side; signing out is what clears the local
				// session and drops the router back to /login.
				await authClient.signOut()
				window.location.assign('/login')
			},
			onError: (mutationError) => {
				// The blocking Organization names ride in the error's data (through the tRPC
				// error formatter) so this can say *which* rather than "it failed".
				const organizations = extractLastAdminOrganizations(mutationError)
				if (organizations) {
					setBlockingOrganizations(organizations)
					return
				}
				setError(t('profile.deleteAccountError'))
			},
		}),
	)

	function handleOpenChange(next: boolean) {
		setOpen(next)
		if (next) return
		// Never reopen onto an already-armed button.
		setConfirmation('')
		setError(null)
		setBlockingOrganizations(null)
	}

	return (
		<AccountRow
			label={t('profile.deleteAccountTitle')}
			description={t('profile.deleteAccountHint')}
			control={
				<Button variant="destructive" size="sm" onClick={() => handleOpenChange(true)}>
					{t('profile.deleteAccountOpen')}
				</Button>
			}
		>
			<AlertDialog open={open} onOpenChange={handleOpenChange}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t('profile.deleteAccountTitle')}</AlertDialogTitle>
						<AlertDialogDescription>{t('profile.deleteAccountIntro')}</AlertDialogDescription>
					</AlertDialogHeader>
					<Alert variant="destructive" role="note">
						<ul className="list-disc pl-5">
							<li>{t('profile.deleteAccountConsequenceImmediate')}</li>
							<li>{t('profile.deleteAccountConsequenceAnonymized')}</li>
							<li>{t('profile.deleteAccountConsequenceAssignments')}</li>
							<li>{t('profile.deleteAccountConsequenceAllOrganizations')}</li>
						</ul>
					</Alert>

					{blockingOrganizations ? (
						<p className="text-sm text-destructive" data-testid="delete-account-last-admin">
							{t('profile.deleteAccountLastAdmin', {
								organizations: blockingOrganizations.join(', '),
							})}
						</p>
					) : (
						<div className="flex flex-col gap-2">
							<label className="text-sm text-muted-foreground" htmlFor="delete-account-confirm">
								{t('profile.deleteAccountConfirmHint', { word: expectedWord })}
							</label>
							<Input
								id="delete-account-confirm"
								value={confirmation}
								onChange={(event) => setConfirmation(event.target.value)}
								placeholder={expectedWord}
								autoComplete="off"
								aria-invalid={error ? true : undefined}
								aria-describedby={error ? errorId : undefined}
							/>
							{error ? (
								<p id={errorId} className="text-sm text-destructive">
									{error}
								</p>
							) : null}
						</div>
					)}

					<AlertDialogFooter>
						<AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
						{blockingOrganizations ? null : (
							<AlertDialogAction
								className={buttonVariants({ variant: 'destructive' })}
								disabled={!armed || deleteAccount.isPending}
								// Guarded here as well as by `disabled`: this is the one control
								// in the app that destroys an account, and `onSelect` on a Radix
								// action fires before any disabled styling would stop a keyboard
								// activation.
								onClick={(event) => {
									// Keep the dialog open — closing it on click would unmount the
									// error/last-Admin message the user needs to read.
									event.preventDefault()
									if (!armed || deleteAccount.isPending) return
									deleteAccount.mutate()
								}}
							>
								{t('profile.deleteAccountSubmit')}
							</AlertDialogAction>
						)}
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</AccountRow>
	)
}
