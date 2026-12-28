import type { OperationRole } from '@faufil/domain'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { Input } from '@/components/ui/input'
import { useCompactLayout } from '@/lib/use-compact-layout'

import type { MemberRow } from './dialogs'
import {
	type ParticipantLookups,
	canManageParticipant,
	sortAndFilterParticipants,
} from './operation-members-filter'
import { RoleFilter } from './operation-members-role-filter'
import { onlyHumanAdmin } from './operation-only-admin'
import { OperationRolesHint } from './operation-roles-hint'
import { hasSeveralOrganizations } from './participant-organizations'
import { type IconComponent, type ParticipantMoyenView, ParticipantRow } from './participant-row'
import { ParticipantsNoMatch } from './participants-empty-states'
import { PhoneParticipantRow } from './phone/phone-member-rows'

// Rows shown before "Afficher tout" (design-refs/1602, op-02).
export const PARTICIPANTS_PAGE_SIZE = 25

interface OperationMembersTableProps {
	operationId: string
	members: MemberRow[]
	organizationName: ParticipantLookups['organizationName']
	moyenOf: (userId: string) => ParticipantMoyenView | null
	currentUserId: string | undefined
	myMembership: MemberRow | null
	onRemove: (member: MemberRow) => void
}

// The Personnes tab of Participants (design-refs/1602, op-02), modeled on the
// Organisation's Personnes table (members-table.tsx).
export function OperationMembersTable({
	operationId,
	members,
	organizationName,
	moyenOf,
	currentUserId,
	myMembership,
	onRemove,
}: OperationMembersTableProps) {
	const { t } = useTranslation()
	const [query, setQuery] = useState('')
	const [role, setRole] = useState<OperationRole | null>(null)
	const [showAll, setShowAll] = useState(false)

	const matching = sortAndFilterParticipants(
		members,
		{ query, role },
		{ organizationName, moyenOf },
	)
	const shown = showAll ? matching : matching.slice(0, PARTICIPANTS_PAGE_SIZE)
	const onlyAdminId = onlyHumanAdmin(members)
	const showOrganization = hasSeveralOrganizations(members)
	const compact = useCompactLayout() // A list of rows on a phone, the table otherwise
	const rowProps = (member: MemberRow) => ({
		operationId,
		member,
		organizationName: showOrganization ? organizationName(member.organizationId) : undefined,
		moyen: moyenOf(member.userId),
		isSelf: member.userId === currentUserId,
		canManage: canManageParticipant(myMembership, member),
		onlyAdmin: member.userId === onlyAdminId,
		onRemove: () => onRemove(member),
	})

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-2">
				<div className="relative w-full max-w-xs">
					<Search
						className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
						aria-hidden="true"
					/>
					<Input
						type="search"
						className="pl-8"
						placeholder={t('operationMembers.search')}
						aria-label={t('operationMembers.search')}
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</div>
				<RoleFilter value={role} onChange={setRole} />
			</div>

			<div className="overflow-x-auto rounded-xl border border-border bg-card">
				{compact ? (
					<ul>
						{shown.map((member) => (
							<PhoneParticipantRow key={member.userId} {...rowProps(member)} />
						))}
					</ul>
				) : (
					<table className="w-full text-sm">
						<thead className="bg-muted/50 text-left text-xs font-medium text-muted-foreground">
							<tr>
								<th className="w-[36%] px-4 py-2.5 font-medium">
									{t('operationMembers.columns.name')}
								</th>
								{showOrganization && (
									<th className="px-4 py-2.5 font-medium">
										{t('operationMembers.columns.organization')}
									</th>
								)}
								<th className="px-4 py-2.5 font-medium">{t('operationMembers.columns.moyen')}</th>
								<th className="px-4 py-2.5 font-medium">
									<span className="inline-flex items-center gap-1">
										{t('operationMembers.columns.role')}
										<OperationRolesHint />
									</span>
								</th>
								<th scope="col" className="w-10">
									<span className="sr-only">{t('common.actionsColumn')}</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{shown.map((member) => (
								<ParticipantRow key={member.userId} {...rowProps(member)} />
							))}
						</tbody>
					</table>
				)}
				{matching.length === 0 && (
					<ParticipantsNoMatch query={query.trim()} onClear={() => setQuery('')} />
				)}
				{shown.length < matching.length && (
					<p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
						{t('operationMembers.shownOf', { shown: shown.length, count: matching.length })}
						{' · '}
						<button
							type="button"
							className="text-foreground hover:underline"
							onClick={() => setShowAll(true)}
						>
							{t('operationMembers.showAll')}
						</button>
					</p>
				)}
			</div>
		</div>
	)
}

// The Moyen cell's lookup: a person's current Assignment, with its Moyen's type icon.
export function moyenLookup(
	assignments: { userId: string | null; assetId: string; assetName: string }[],
	assets: { id: string; assetTypeId: string }[],
	assetTypes: { id: string; icon: string }[],
): (userId: string) => ParticipantMoyenView | null {
	const byUser = new Map(
		assignments.flatMap((a) => (a.userId === null ? [] : [[a.userId, a] as const])),
	)
	return (userId) => {
		const assignment = byUser.get(userId)
		if (!assignment) return null
		const typeId = assets.find((asset) => asset.id === assignment.assetId)?.assetTypeId
		const icon = assetTypes.find((type) => type.id === typeId)?.icon
		const Icon = ((icon && ICON_COMPONENTS[icon as keyof typeof ICON_COMPONENTS]) ??
			ICON_COMPONENTS.Truck) as IconComponent
		return { assetId: assignment.assetId, assetName: assignment.assetName, Icon }
	}
}
