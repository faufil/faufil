import type { CreateFirstAdminInput } from '@faufil/domain'
import type { FieldErrors, UseFormRegister } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'

// Step 1 of the self-hosted first-run wizard: the setup token,
// the account, then the Organization. A refusal of the server (wrong token, address or
// tag taken) is set on its field.
export function SetupFields({
	register,
	errors,
	passwordMinLength,
}: {
	register: UseFormRegister<CreateFirstAdminInput>
	errors: FieldErrors<CreateFirstAdminInput>
	passwordMinLength: number
}) {
	const { t } = useTranslation()
	const required = t('setup.required')
	// A server refusal carries its own i18n key; a resolver error falls back to the field's.
	const serverError = (name: keyof CreateFirstAdminInput) =>
		errors[name]?.type === 'server' ? t(errors[name]?.message ?? '') : undefined
	const field = (name: keyof CreateFirstAdminInput) => ({
		id: `setup-${name}`,
		'aria-invalid': errors[name] ? true : undefined,
		...register(name),
	})

	return (
		<>
			<FormField
				id="setup-setupToken"
				label={t('setup.tokenLabel')}
				error={serverError('setupToken') ?? (errors.setupToken && required)}
				description={errors.setupToken ? undefined : t('setup.tokenHint')}
			>
				<Input autoComplete="off" spellCheck={false} {...field('setupToken')} />
			</FormField>
			<fieldset className="flex flex-col gap-4">
				<legend className="mb-3 text-sm font-medium">{t('setup.accountSection')}</legend>
				<FormField
					id="setup-name"
					label={t('orgInvite.adminNameLabel')}
					error={errors.name && required}
				>
					<Input autoComplete="name" {...field('name')} />
				</FormField>
				<FormField
					id="setup-email"
					label={t('orgInvite.emailLabel')}
					error={serverError('email') ?? (errors.email && t('auth.invalidEmail'))}
				>
					<Input type="email" autoComplete="email" {...field('email')} />
				</FormField>
				<FormField
					id="setup-password"
					label={t('orgInvite.passwordLabel')}
					error={errors.password && t('auth.passwordTooShort', { min: passwordMinLength })}
					description={
						errors.password
							? undefined
							: t('auth.passwordMinLengthHint', { min: passwordMinLength })
					}
				>
					<Input type="password" autoComplete="new-password" {...field('password')} />
				</FormField>
			</fieldset>
			<fieldset className="flex flex-col gap-4">
				<legend className="mb-3 text-sm font-medium">{t('setup.organizationSection')}</legend>
				<FormField
					id="setup-organizationName"
					label={t('orgInvite.organizationNameLabel')}
					error={errors.organizationName && required}
				>
					<Input autoComplete="organization" {...field('organizationName')} />
				</FormField>
				<FormField
					id="setup-organizationTag"
					label={t('orgInvite.tagLabel')}
					error={serverError('organizationTag') ?? (errors.organizationTag && required)}
					description={errors.organizationTag ? undefined : t('orgInvite.tagHint')}
				>
					<Input {...field('organizationTag')} />
				</FormField>
			</fieldset>
		</>
	)
}
