import type { UseFormRegisterReturn } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormField } from '@/components/form-field'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

type AssetFieldName = 'name' | 'assetTypeId' | 'statusId' | 'teamId'

// The form shared by CreateAssetDialog and EditAssetDialog. `register` is
// narrowed to these fields, so each dialog passes its own form's `register` as is.
export function AssetFormFields({
	idPrefix,
	register,
	errors,
	teams,
	statuses,
	assetTypes,
}: {
	idPrefix: string
	register: (name: AssetFieldName) => UseFormRegisterReturn<string>
	errors: { name?: string; assetTypeId?: string }
	teams: { id: string; name: string }[]
	statuses: { id: string; label: string | null }[]
	assetTypes: { id: string; name: string }[]
}) {
	const { t } = useTranslation()
	const id = (field: string) => `${idPrefix}-${field}`
	return (
		<>
			<FormField id={id('name')} label={t('assets.name')} error={errors.name}>
				<Input id={id('name')} {...register('name')} />
			</FormField>
			<FormField id={id('type')} label={t('assets.type')} error={errors.assetTypeId}>
				<Select id={id('type')} {...register('assetTypeId')}>
					{assetTypes.map((assetType) => (
						<option key={assetType.id} value={assetType.id}>
							{assetType.name}
						</option>
					))}
				</Select>
			</FormField>
			<FormField id={id('status')} label={t('assets.status')}>
				<Select id={id('status')} {...register('statusId')}>
					{statuses.map((status) => (
						<option key={status.id} value={status.id}>
							{status.label}
						</option>
					))}
				</Select>
			</FormField>
			<FormField id={id('team')} label={t('assets.team')}>
				<Select id={id('team')} {...register('teamId')}>
					<option value="">{t('assets.noTeam')}</option>
					{teams.map((team) => (
						<option key={team.id} value={team.id}>
							{team.name}
						</option>
					))}
				</Select>
			</FormField>
		</>
	)
}
