import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AgentBadge } from '@/components/agent-badge'
import { useAgentRoleLabel } from '@/components/member-identity'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { PersonRowAvatar } from './person-row-avatar'
import type { PersonRow, RowDetail } from './person-rows'

function useDetailText(organizationName: string | null) {
	const { t, i18n } = useTranslation()
	const agentRoleLabel = useAgentRoleLabel()
	const day = (date: Date) =>
		new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' }).format(date)
	return (detail: RowDetail): string => {
		switch (detail.kind) {
			case 'email':
				return detail.email
			case 'agentRole':
				return agentRoleLabel(detail.role)
			case 'onAsset':
				return t(
					detail.hidden ? 'workspace.addPeople.onAssetHidden' : 'workspace.addPeople.onAsset',
					{
						name: detail.assetName,
					},
				)
			case 'organizationInvitation':
				return t('workspace.addPeople.organizationInvitation', {
					organization: organizationName ?? '',
				})
			case 'invitationSent':
				return detail.role
					? t('workspace.addPeople.invitationSentWithRole', {
							date: day(detail.date),
							role: t(`operationMembers.role.${detail.role}`),
						})
					: t('workspace.addPeople.invitationSent', { date: day(detail.date) })
			case 'invitationExpired':
				return t('workspace.addPeople.invitationExpired', { date: day(detail.date) })
			case 'pending':
				return t(`workspace.addPeople.pending.${detail.verb}`)
			case 'failed':
				return t(`workspace.addPeople.failed.${detail.reason}`)
			default:
				return t(`workspace.addPeople.detail.${detail.kind}`)
		}
	}
}

const WARNING_KINDS = new Set(['invitationExpired'])
const ERROR_KINDS = new Set(['invalid', 'incomplete', 'failed'])

// One person in « Ajouter des personnes »: what person-rows.ts decided, drawn.
export function AddPeopleRow({
	row,
	primary = false,
	organizationName,
	onAction,
	onCancel,
}: {
	row: PersonRow
	primary?: boolean
	organizationName: string | null
	onAction: (row: PersonRow) => void
	onCancel: (row: PersonRow) => void
}) {
	const { t } = useTranslation()
	const detailText = useDetailText(organizationName)
	const [confirming, setConfirming] = useState(false)
	const detail = [detailText(row.detail), row.disambiguation].filter(Boolean).join(' · ')

	return (
		<li className="flex items-center gap-3 py-1.5" data-testid="add-people-row">
			<PersonRowAvatar row={row} />
			<span className="flex min-w-0 flex-1 flex-col">
				<span className="flex items-center gap-1.5 truncate text-sm font-medium">
					<span className="truncate">{row.title}</span>
					{row.isAgent && <AgentBadge />}
				</span>
				<span
					className={cn(
						'flex items-center gap-1 truncate text-xs text-muted-foreground',
						row.detail.kind === 'inOperation' && 'text-primary',
						WARNING_KINDS.has(row.detail.kind) && 'text-amber-700 dark:text-amber-400',
						ERROR_KINDS.has(row.detail.kind) && 'text-destructive',
					)}
				>
					{row.detail.kind === 'inOperation' && <Check aria-hidden className="size-3.5 shrink-0" />}
					<span className="truncate">{detail}</span>
				</span>
			</span>
			{confirming ? (
				<span className="flex gap-1">
					<Button size="sm" variant="outline" onClick={() => setConfirming(false)}>
						{t('workspace.addPeople.keepInvitation')}
					</Button>
					<Button
						size="sm"
						variant="destructive"
						onClick={() => {
							setConfirming(false)
							onCancel(row)
						}}
					>
						{t('workspace.addPeople.cancelInvitation')}
					</Button>
				</span>
			) : (
				<>
					{row.action && (
						<Button
							size="sm"
							variant={primary ? 'default' : 'outline'}
							disabled={row.pending}
							aria-label={`${t(`workspace.addPeople.action.${row.action}`)} ${row.title}`}
							onClick={() => onAction(row)}
						>
							{t(`workspace.addPeople.action.${row.action}`)}
						</Button>
					)}
					{row.cancellable && (
						<Button
							size="icon-sm"
							variant="ghost"
							disabled={row.pending}
							aria-label={t('workspace.addPeople.cancelInvitationOf', { email: row.title })}
							onClick={() => setConfirming(true)}
						>
							<X />
						</Button>
					)}
				</>
			)}
		</li>
	)
}
