import { Ellipsis } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ICON_COMPONENTS } from '@/components/icon-picker'
import { MemberIdentity, useAgentRoleLabel } from '@/components/member-identity'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { statusChip } from '@/lib/status-badge-style'

import type { AssetRow, AssetTypeRow } from '../dialogs'
import { MemberRoleMenu } from '../operation-role-menu'
import type { ParticipantRow } from '../participant-row'
import { PhoneSettingsRow } from './phone-settings-row'

// Moyens et équipes and Participants on a phone: one row per Moyen or person, its
// columns in the detail line, its menu on the right.

export function PhoneAssetLine({
	asset,
	assetType,
	status,
	crewNames,
	menu,
}: {
	asset: AssetRow
	assetType: AssetTypeRow | undefined
	status: { label: string; color: string } | undefined
	crewNames: string[] | undefined
	menu: ReactNode
}) {
	const { t } = useTranslation()
	const Icon = assetType ? (ICON_COMPONENTS[assetType.icon] ?? ICON_COMPONENTS.Truck) : null
	const detail = [
		assetType?.name,
		crewNames?.join(', ') ?? t('workspace.parametres.moyensEquipes.noCrew'),
	]
	return (
		<div className="border-b border-border last:border-b-0">
			<PhoneSettingsRow
				leading={Icon && <Icon className="size-5 shrink-0 text-muted-foreground" />}
				title={<span className="truncate">{asset.name}</span>}
				detail={
					<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
						<span>{detail.filter(Boolean).join(' · ')}</span>
						{status && (
							<Badge {...statusChip(status.color, 'border-transparent text-[10px]')}>
								{status.label}
							</Badge>
						)}
					</span>
				}
				trailing={menu}
			/>
		</div>
	)
}

type ParticipantProps = ComponentProps<typeof ParticipantRow>

// The role stays a control of its own in the detail line, as in the desktop's Rôle column;
// the ⋯ menu removes the person.
export function PhoneParticipantRow({
	operationId,
	member,
	organizationName,
	moyen,
	isSelf,
	canManage,
	onlyAdmin,
	onRemove,
}: ParticipantProps) {
	const { t } = useTranslation()
	const agentRoleLabel = useAgentRoleLabel()
	const where = [
		organizationName === undefined
			? null
			: (organizationName ?? t('operationMembers.noOrganization')),
		moyen ? moyen.assetName : t('operationMembers.noMoyen'),
	]
	return (
		<li className="flex items-center gap-2 border-b border-border py-2.5 pr-1 pl-3 last:border-b-0">
			<div className="flex min-w-0 flex-1 flex-col gap-1.5">
				<MemberIdentity
					member={member}
					selfLabel={isSelf ? t('operationMembers.you') : null}
					agentDetail={agentRoleLabel(member.agentOrganizationRole)}
				/>
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-11 text-sm text-muted-foreground">
					{canManage ? (
						<MemberRoleMenu {...{ operationId, member, isSelf, onlyAdmin }} />
					) : (
						<span className="text-foreground">{t(`operationMembers.role.${member.role}`)}</span>
					)}
					<span>{where.filter(Boolean).join(' · ')}</span>
				</div>
			</div>
			{canManage && !isSelf && (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon"
							aria-label={t('operationMembers.actions', { name: member.userName })}
							disabled={onlyAdmin}
							title={onlyAdmin ? t('operationMembers.onlyAdmin') : undefined}
						>
							<Ellipsis />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem variant="destructive" onSelect={onRemove}>
							{t('operationMembers.remove')}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			)}
		</li>
	)
}
