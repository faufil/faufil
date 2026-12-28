import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import type { AuthRefusal } from '@faufil/domain'

import { AccountRow } from '@/components/account-section'
import { FormField } from '@/components/form-field'
import { SavedIndicator, useSettingSave } from '@/components/setting-row'
import { Button } from '@/components/ui/button'
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { authClient } from '@/lib/auth-client'
import { authErrorText, settleAuthCall } from '@/lib/auth-error'
import { useTRPC } from '@/lib/trpc'

// « Mot de passe » in « Connexion »: « Changer… » opens a dialog, and a refusal is
// explained in the language of the app.

// Better Auth's default `minPasswordLength` (no override in packages/db/src/auth.ts), the same
// bound `account.setPassword` checks.
const PASSWORD_MIN_LENGTH = 8

// Better Auth's error `message` is raw English: translated by `code`, then by the common
// table (too many attempts, no answer).
function passwordErrorMessage(
	error: AuthRefusal,
	t: (key: string, o?: Record<string, unknown>) => string,
) {
	if (error.code === 'PASSWORD_TOO_SHORT') {
		return t('auth.passwordTooShort', { min: PASSWORD_MIN_LENGTH })
	}
	if (error.code === 'PASSWORD_TOO_LONG') return t('auth.passwordTooLong')
	if (error.code === 'INVALID_PASSWORD') return t('profile.passwordWrong')
	return authErrorText(error, t, 'profile.passwordChangeError')
}

function NewPasswordField({
	id,
	error,
	registration,
}: {
	id: string
	error: boolean
	registration: ReturnType<ReturnType<typeof useForm<{ newPassword: string }>>['register']>
}) {
	const { t } = useTranslation()
	return (
		<FormField
			id={id}
			label={t('auth.newPassword')}
			error={error ? t('auth.passwordTooShort', { min: PASSWORD_MIN_LENGTH }) : undefined}
		>
			<Input id={id} type="password" autoComplete="new-password" {...registration} />
		</FormField>
	)
}

const changePasswordSchema = z.object({
	currentPassword: z.string().min(1),
	newPassword: z.string().min(PASSWORD_MIN_LENGTH),
})
type ChangePasswordInput = z.infer<typeof changePasswordSchema>

// The account already has a `credential` row: `authClient.changePassword` requires proving the
// current one.
function ChangePasswordForm({ onDone }: { onDone: () => void }) {
	const { t } = useTranslation()
	const [serverError, setServerError] = useState<string | null>(null)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<ChangePasswordInput>({ resolver: zodResolver(changePasswordSchema) })

	async function onSubmit(input: ChangePasswordInput) {
		setServerError(null)
		const { error } = await settleAuthCall(authClient.changePassword(input))
		if (error) return setServerError(passwordErrorMessage(error, t))
		onDone()
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<FormField
				id="current-password"
				label={t('profile.currentPassword')}
				error={errors.currentPassword ? t('auth.passwordRequired') : undefined}
			>
				<Input
					id="current-password"
					type="password"
					autoComplete="current-password"
					{...register('currentPassword')}
				/>
			</FormField>
			<NewPasswordField
				id="profile-new-password"
				error={!!errors.newPassword}
				registration={register('newPassword')}
			/>
			{serverError && (
				<p role="alert" className="text-sm text-destructive">
					{serverError}
				</p>
			)}
			<DialogFooter>
				<Button type="submit" disabled={isSubmitting}>
					{t('common.save')}
				</Button>
			</DialogFooter>
		</form>
	)
}

const setPasswordSchema = z.object({ newPassword: z.string().min(PASSWORD_MIN_LENGTH) })
type SetPasswordInput = z.infer<typeof setPasswordSchema>

// The account has no `credential` row: a single field through `account.setPassword`, no
// current password to ask for.
function SetPasswordForm({ onDone }: { onDone: () => void }) {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const [serverError, setServerError] = useState<string | null>(null)
	const {
		register,
		handleSubmit,
		formState: { errors, isSubmitting },
	} = useForm<SetPasswordInput>({ resolver: zodResolver(setPasswordSchema) })
	const setPassword = useMutation(
		trpc.account.setPassword.mutationOptions({ meta: { suppressErrorToast: true } }),
	)

	async function onSubmit(input: SetPasswordInput) {
		setServerError(null)
		try {
			await setPassword.mutateAsync(input)
			onDone()
		} catch {
			setServerError(t('profile.passwordChangeError'))
		}
	}

	return (
		<form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
			<NewPasswordField
				id="profile-set-password"
				error={!!errors.newPassword}
				registration={register('newPassword')}
			/>
			{serverError && (
				<p role="alert" className="text-sm text-destructive">
					{serverError}
				</p>
			)}
			<DialogFooter>
				<Button type="submit" disabled={isSubmitting}>
					{t('common.save')}
				</Button>
			</DialogFooter>
		</form>
	)
}

// `account.hasPassword` decides between the two forms. No button while it loads: offering
// to change a password that turns out not to exist is worse than a brief blank.
export function PasswordRow() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const queryClient = useQueryClient()
	const hasPasswordQuery = trpc.account.hasPassword.queryOptions()
	const { data: hasPassword } = useQuery(hasPasswordQuery)
	const [open, setOpen] = useState(false)
	const save = useSettingSave()

	function done() {
		setOpen(false)
		void save.run(() => queryClient.invalidateQueries({ queryKey: hasPasswordQuery.queryKey }))
	}

	return (
		<AccountRow
			label={t('profile.passwordTitle')}
			control={
				hasPassword !== undefined && (
					<>
						<SavedIndicator state={save.state} />
						<Button variant="outline" size="sm" onClick={() => setOpen(true)}>
							{hasPassword ? t('profile.passwordChange') : t('profile.passwordSet')}
						</Button>
					</>
				)
			}
		>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{hasPassword ? t('profile.passwordChangeTitle') : t('profile.setPasswordTitle')}
						</DialogTitle>
					</DialogHeader>
					{hasPassword ? <ChangePasswordForm onDone={done} /> : <SetPasswordForm onDone={done} />}
				</DialogContent>
			</Dialog>
		</AccountRow>
	)
}
