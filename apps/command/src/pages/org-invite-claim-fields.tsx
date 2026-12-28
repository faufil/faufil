import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { ORG_INVITE_PASSWORD_MIN_LENGTH, type OrgInviteFormInput } from './org-invite-form'
import { OrgInviteLogoField } from './org-invite-logo-field'

// The fields of « Créer votre compte » (maquette 03-compte): no tag field (the server
// derives it), an optional logo, and for a TRIAL invite the consent of the people who will be
// tracked. Step 1 of 2: the Activity comes next.
export function ClaimFields({
	email,
	emailError,
	isTrial,
	logo,
	onLogoChange,
	register,
	errors,
}: {
	email: string
	emailError: string | undefined
	isTrial: boolean
	logo: File | null
	onLogoChange: (file: File | null) => void
	register: UseFormRegister<OrgInviteFormInput>
	errors: FieldErrors<OrgInviteFormInput>
}) {
	const { t } = useTranslation()
	const fieldError = (name: keyof OrgInviteFormInput) => {
		const key = errors[name]?.message
		return key ? t(key, { min: ORG_INVITE_PASSWORD_MIN_LENGTH }) : undefined
	}
	const field = (name: Exclude<keyof OrgInviteFormInput, 'trialConsent'>) => ({
		id: `org-invite-${name}`,
		'aria-invalid': errors[name] ? true : undefined,
		'aria-describedby': errors[name] ? `org-invite-${name}-error` : undefined,
		...register(name),
	})

	return (
		<>
			<FormField id="org-invite-email" label={t('orgInvite.emailLabel')} error={emailError}>
				<Input
					id="org-invite-email"
					type="email"
					readOnly
					value={email}
					className="bg-muted/50 text-muted-foreground"
				/>
			</FormField>
			<FormField
				id="org-invite-organizationName"
				label={t('orgInvite.organizationNameLabel')}
				error={fieldError('organizationName')}
			>
				<Input autoComplete="organization" {...field('organizationName')} />
			</FormField>
			<OrgInviteLogoField file={logo} onChange={onLogoChange} />
			<FormField
				id="org-invite-adminName"
				label={t('orgInvite.adminNameLabel')}
				error={fieldError('adminName')}
			>
				<Input autoComplete="name" {...field('adminName')} />
			</FormField>
			<FormField
				id="org-invite-password"
				label={t('orgInvite.passwordWithMinLabel', { min: ORG_INVITE_PASSWORD_MIN_LENGTH })}
				error={fieldError('password')}
			>
				<Input type="password" autoComplete="new-password" {...field('password')} />
			</FormField>
			{isTrial && (
				<div className="flex flex-col gap-1.5">
					<label htmlFor="org-invite-trialConsent" className="flex items-start gap-3 text-sm">
						<input
							id="org-invite-trialConsent"
							type="checkbox"
							className="mt-0.5 size-5 shrink-0 accent-primary"
							aria-invalid={errors.trialConsent ? true : undefined}
							aria-describedby={errors.trialConsent ? 'org-invite-trialConsent-error' : undefined}
							{...register('trialConsent')}
						/>
						<span>{t('orgInvite.trialConsent')}</span>
					</label>
					{errors.trialConsent && (
						<p id="org-invite-trialConsent-error" role="alert" className="text-sm text-destructive">
							{fieldError('trialConsent')}
						</p>
					)}
				</div>
			)}
		</>
	)
}
