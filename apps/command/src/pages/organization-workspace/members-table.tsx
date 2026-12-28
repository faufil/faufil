import { Ellipsis, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { MemberIdentity } from '@/components/member-identity'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { HelpHint } from '@/components/ui/help-hint'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { visibleAddress } from '@/lib/member-address'
import { normalizeSearch } from '@/lib/moyen-filter'
import { useCompactLayout } from '@/lib/use-compact-layout'

import { type MemberRow, MemberSessionsDialog, RemoveMemberDialog } from './member-dialogs'
import { type MemberKind, MemberKindFilter, filterByKind } from './member-kind-filter'
import { MemberRoleSelect, ROLE_ORDER } from './member-role-select'
import { PhoneMemberList } from './phone-member-list'

// Rows shown before "Afficher tout" (design-refs/1602, org-02).
export const MEMBERS_PAGE_SIZE = 25

// Admins first, then Editors, then Members; by name within a role.
export function sortAndFilterMembers(members: MemberRow[], query: string): MemberRow[] {
	const needle = normalizeSearch(query)
	return members
		.filter(
			(m) => !needle || normalizeSearch(`${m.userName} ${visibleAddress(m)}`).includes(needle),
		)
		.sort(
			(a, b) =>
				ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) ||
				a.userName.localeCompare(b.userName),
		)
}

function OperationsCell({ operations }: { operations: MemberRow['operations'] }) {
	const { t } = useTranslation()
	if (operations.length === 0) {
		return <span className="text-muted-foreground">{t('organizationMembers.noOperation')}</span>
	}
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button type="button" className="cursor-default text-left">
					{t('organizationMembers.operationCount', { count: operations.length })}
				</button>
			</TooltipTrigger>
			<TooltipContent>
				<ul>
					{operations.map((operation) => (
						<li key={operation.id}>{operation.name}</li>
					))}
				</ul>
			</TooltipContent>
		</Tooltip>
	)
}

function MemberTableRow({
	member,
	organizationId,
	isSelf,
	isAdmin,
	onViewSessions,
	onRemove,
}: {
	member: MemberRow
	organizationId: string
	isSelf: boolean
	isAdmin: boolean
	onViewSessions: () => void
	onRemove: () => void
}) {
	const { t } = useTranslation()
	return (
		<tr className="border-t border-border">
			<td className="px-4 py-2.5">
				<MemberIdentity
					member={member}
					selfLabel={isSelf ? t('organizationMembers.you') : null}
					agentDetail={
						member.agentCreatedByName
							? t('organizationMembers.agents.createdBy', { name: member.agentCreatedByName })
							: t('organizationMembers.agents.createdByUnknown')
					}
				/>
			</td>
			<td className="px-4 py-2.5">
				<OperationsCell operations={member.operations} />
			</td>
			<td className="px-4 py-2.5">
				{/* Role changes and removal are ADMIN-only server-side. */}
				<MemberRoleSelect organizationId={organizationId} member={member} disabled={!isAdmin} />
			</td>
			<td className="px-4 py-2.5">
				<Button
					variant="link"
					size="sm"
					className="h-auto px-0"
					disabled={!isAdmin}
					title={isAdmin ? undefined : t('common.insufficientRole')}
					onClick={onViewSessions}
				>
					{t('organizationMembers.viewSessions')}
				</Button>
			</td>
			<td className="px-2 py-2.5 text-right">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={t('organizationMembers.actions', { name: member.userName })}
							disabled={isSelf || !isAdmin}
							title={isAdmin && !isSelf ? undefined : t('common.insufficientRole')}
						>
							<Ellipsis />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem variant="destructive" onSelect={onRemove}>
							{t('organizationMembers.remove')}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</td>
		</tr>
	)
}

// The Personnes table (design-refs/1602, org-02).
export function MembersTable({
	members,
	organizationId,
	currentUserId,
	isAdmin,
}: {
	members: MemberRow[]
	organizationId: string
	currentUserId: string | undefined
	isAdmin: boolean
}) {
	const { t } = useTranslation()
	const [query, setQuery] = useState('')
	const [kind, setKind] = useState<MemberKind>('all')
	const [showAll, setShowAll] = useState(false)
	const [removingMember, setRemovingMember] = useState<MemberRow | null>(null)
	const [viewingSessionsFor, setViewingSessionsFor] = useState<MemberRow | null>(null)
	const compact = useCompactLayout() // Rows with ⋯ instead of the table

	const matching = sortAndFilterMembers(filterByKind(members, kind), query)
	const shown = showAll ? matching : matching.slice(0, MEMBERS_PAGE_SIZE)

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-3">
				<MemberKindFilter members={members} value={kind} onChange={setKind} />
				<div className="relative w-full max-w-xs">
					<Search
						className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
						aria-hidden="true"
					/>
					<Input
						type="search"
						className="pl-8"
						placeholder={t('organizationMembers.search')}
						aria-label={t('organizationMembers.search')}
						value={query}
						onChange={(e) => setQuery(e.target.value)}
					/>
				</div>
			</div>

			<div className="overflow-x-auto rounded-xl border border-border bg-card">
				{compact ? (
					<PhoneMemberList
						members={shown}
						organizationId={organizationId}
						currentUserId={currentUserId}
						isAdmin={isAdmin}
						onViewSessions={setViewingSessionsFor}
						onRemove={setRemovingMember}
					/>
				) : (
					<table className="w-full text-sm">
						<thead className="bg-muted/50 text-left text-xs font-medium text-muted-foreground">
							<tr>
								<th className="w-[42%] px-4 py-2.5 font-medium">
									{t('organizationMembers.columns.name')}
								</th>
								<th className="px-4 py-2.5 font-medium">
									{t('organizationMembers.columns.operations')}
								</th>
								<th className="px-4 py-2.5 font-medium">
									<span className="inline-flex items-center gap-1">
										{t('organizationMembers.columns.role')}
										<HelpHint i18nKey="organizationMembers.roleHelp" />
									</span>
								</th>
								<th className="px-4 py-2.5 font-medium">
									{t('organizationMembers.columns.sessions')}
								</th>
								<th scope="col" className="w-10">
									<span className="sr-only">{t('common.actionsColumn')}</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{shown.map((member) => (
								<MemberTableRow
									key={member.userId}
									member={member}
									organizationId={organizationId}
									isSelf={member.userId === currentUserId}
									isAdmin={isAdmin}
									onViewSessions={() => setViewingSessionsFor(member)}
									onRemove={() => setRemovingMember(member)}
								/>
							))}
						</tbody>
					</table>
				)}
				{matching.length === 0 && (
					<p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
						{t(members.length === 0 ? 'organizationMembers.empty' : 'organizationMembers.noMatch')}
					</p>
				)}
				{shown.length < matching.length && (
					<p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
						{t('organizationMembers.shownOf', { shown: shown.length, count: matching.length })}
						{' · '}
						<button
							type="button"
							className="text-foreground hover:underline"
							onClick={() => setShowAll(true)}
						>
							{t('organizationMembers.showAll')}
						</button>
					</p>
				)}
			</div>

			<RemoveMemberDialog
				member={removingMember}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setRemovingMember(null)}
			/>
			<MemberSessionsDialog
				member={viewingSessionsFor}
				organizationId={organizationId}
				onOpenChange={(open) => !open && setViewingSessionsFor(null)}
			/>
		</div>
	)
}
