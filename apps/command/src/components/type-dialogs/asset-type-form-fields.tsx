import type { IconName } from '@faufil/domain'
import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { IconPicker } from '@/components/icon-picker'
import { HelpHint } from '@/components/ui/help-hint'

import { ProfileSelect } from './shared'
import { type NamedRows, TypeNameField } from './type-name-field'

// The Asset Type form, shared by the Template and Operation dialogs of
// asset-type-dialogs.tsx (same split as the POI and Zone forms). `register` is
// narrowed to the fields drawn here, so each dialog passes its own form's `register`.
export function AssetTypeFormFields({
	idPrefix,
	register,
	nameError,
	rows,
	ownId,
	icon,
	onIconChange,
	profileHelp,
}: {
	idPrefix: string
	register: (name: 'name' | 'profile') => UseFormRegisterReturn<string>
	nameError: string | undefined
	rows: NamedRows
	ownId?: string
	icon: IconName
	onIconChange: (icon: IconName) => void
	// The glossary chip on the routing profile, shown in the Operation dialogs.
	profileHelp?: boolean
}) {
	const { t } = useTranslation()
	const id = (field: string) => `${idPrefix}-${field}`
	return (
		<>
			<TypeNameField
				id={id('name')}
				label={t('assetTypes.name')}
				error={nameError}
				registration={register('name')}
				rows={rows}
				ownId={ownId}
			/>
			<FormField
				id={id('profile')}
				label={t('assetTypes.profile')}
				help={profileHelp && <HelpHint term="profil-routage" />}
			>
				<ProfileSelect id={id('profile')} {...register('profile')} />
			</FormField>
			<FormField id={id('icon')} label={t('assetTypes.icon')}>
				<IconPicker value={icon} onChange={onIconChange} />
			</FormField>
		</>
	)
}
