import type { OperationRole } from '@faufil/domain'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'

import type { ParticipatingOrganizationRow } from '../dialogs'
import type { PersonRow } from './person-rows'
import type { AddPeopleSettings } from './use-add-people-actions'

// The window's choices: role, Organization and « Ajouter aussi à
// l'organisation X », plus the single button under a pasted list.

export function RoleField({
	value,
	roles,
	onChange,
}: {
	value: OperationRole
	roles: OperationRole[]
	onChange: (role: OperationRole) => void
}) {
	const { t } = useTranslation()
	const id = useId()
	return (
		<span className="flex items-center gap-3 text-sm">
			<label htmlFor={id}>{t('workspace.addPeople.role')}</label>
			<Select
				id={id}
				value={value}
				onChange={(event) => onChange(event.target.value as OperationRole)}
			>
				{roles.map((role) => (
					<option key={role} value={role}>
						{t(`operationMembers.role.${role}`)}
					</option>
				))}
			</Select>
		</span>
	)
}

// An Admin chooses the Organization when several participate; an Observateur's QR
// code has neither Organization nor box.
export function OrganizationFields({
	settings,
	organizations,
	showChoice,
	onChange,
}: {
	settings: AddPeopleSettings
	organizations: ParticipatingOrganizationRow[]
	showChoice: boolean
	onChange: (settings: AddPeopleSettings) => void
}) {
	const { t } = useTranslation()
	const selectId = useId()
	const boxId = useId()
	const name = organizations.find((o) => o.id === settings.organizationId)?.name ?? ''
	return (
		<>
			{showChoice && (
				<span className="flex items-center gap-3 text-sm">
					<label htmlFor={selectId}>{t('workspace.addPeople.organization')}</label>
					<Select
						id={selectId}
						value={settings.organizationId ?? ''}
						onChange={(event) => onChange({ ...settings, organizationId: event.target.value })}
					>
						{organizations.map((organization) => (
							<option key={organization.id} value={organization.id}>
								{organization.name}
							</option>
						))}
					</Select>
				</span>
			)}
			{settings.organizationId && (
				<label htmlFor={boxId} className="flex min-h-6 items-center gap-2 text-sm">
					<input
						id={boxId}
						type="checkbox"
						checked={settings.attachToOrganization}
						onChange={(event) =>
							onChange({ ...settings, attachToOrganization: event.target.checked })
						}
					/>
					{t('workspace.addPeople.attach', { organization: name })}
				</label>
			)}
		</>
	)
}

// « Ajouter 1 personne et en inviter 2 », shown from two possible actions on.
export function BulkButton({
	bulk,
	disabled,
	onRun,
}: {
	bulk: { adds: PersonRow[]; invites: PersonRow[] }
	disabled: boolean
	onRun: () => void
}) {
	const { t } = useTranslation()
	const adds = bulk.adds.length
	const invites = bulk.invites.length
	const label =
		adds > 0 && invites > 0
			? t('workspace.addPeople.bulk.addAndInvite', { count: adds, invites })
			: adds > 0
				? t('workspace.addPeople.bulk.add', { count: adds })
				: t('workspace.addPeople.bulk.invite', { count: invites })
	return (
		<Button size="lg" disabled={disabled} onClick={onRun}>
			{label}
		</Button>
	)
}
