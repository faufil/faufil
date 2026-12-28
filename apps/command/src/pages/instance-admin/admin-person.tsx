import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { AgentAvatar } from '@/components/agent-avatar'
import { OrganizationAvatar } from '@/components/organization-avatar'
import { PersonAvatar, type PersonAvatarSize } from '@/components/person-avatar'
import type { RouterOutputs } from '@/lib/trpc'
import { cn } from '@/lib/utils'

// A person in the Instance administration: their photo (initials when there is none or
// it does not load), an Agent's robot. Decorative: the name next to it is what is read.
export function AdminPersonAvatar({
	name,
	image,
	isAgent = false,
	size = 32,
	className,
}: {
	name: string
	image: string | null
	isAgent?: boolean
	size?: PersonAvatarSize
	className?: string
}) {
	if (isAgent) return <AgentAvatar className={cn(size === 24 && 'size-6', className)} />
	return (
		<span aria-hidden className="flex shrink-0">
			<PersonAvatar name={name} image={image} size={size} className={className} />
		</span>
	)
}

// A name that opens the person's fiche.
export const NAME_LINK = 'truncate font-medium text-foreground hover:underline'

// The avatar, then the name, and a detail line under it when there is one. `children` replaces
// the plain name (a link to a fiche, say).
export function AdminPerson({
	name,
	image,
	isAgent = false,
	detail,
	size = 24,
	children,
	className,
}: {
	name: string
	image: string | null
	isAgent?: boolean
	detail?: string | null
	size?: PersonAvatarSize
	children?: ReactNode
	className?: string
}) {
	return (
		<span className={cn('flex min-w-0 items-center gap-2', className)}>
			<AdminPersonAvatar name={name} image={image} isAgent={isAgent} size={size} />
			<span className="flex min-w-0 flex-col">
				{children ?? <span className="truncate font-medium">{name}</span>}
				{detail && <span className="truncate text-xs text-muted-foreground">{detail}</span>}
			</span>
		</span>
	)
}

interface Member {
	userId: string
	name: string | null
	email: string | null
	userImage: string | null
	isAgent: boolean
}

// A member of an Organisation or an Operation: their name, else their address, else their id.
export function MemberPerson({
	member,
	withEmail = false,
}: { member: Member; withEmail?: boolean }) {
	return (
		<AdminPerson
			name={member.name ?? member.email ?? member.userId}
			image={member.userImage}
			isAgent={member.isAgent}
			detail={withEmail ? member.name && member.email : null}
			size={withEmail ? 32 : 24}
		/>
	)
}

type JournalRow = RouterOutputs['instanceAdmin']['getOperationJournal']['rows'][number]

// The author of a Journal entry, or « Anonymisé » once the author is gone.
export function JournalAuthor({
	entry,
}: { entry: Pick<JournalRow, 'authorName' | 'authorImage' | 'authorIsAgent'> }) {
	const { t } = useTranslation()
	if (entry.authorName === null) {
		return <span className="truncate">{t('instanceAdmin.journal.anonymized')}</span>
	}
	return (
		<AdminPerson name={entry.authorName} image={entry.authorImage} isAgent={entry.authorIsAgent} />
	)
}

type AuditRow = RouterOutputs['instanceAdmin']['listAuditLog']['rows'][number]

// The actor of a Registre line; their id when the account is gone.
export function RegistryActor({
	row,
}: { row: Pick<AuditRow, 'actorName' | 'actorUserId' | 'actorImage' | 'actorIsAgent'> }) {
	return (
		<AdminPerson
			name={row.actorName ?? row.actorUserId}
			image={row.actorImage}
			isAgent={row.actorIsAgent}
		/>
	)
}

type UserRow = RouterOutputs['instanceAdmin']['listUsers']['rows'][number]

// The « Organisations » column of the Utilisateurs list: each one, with its logo and a link to
// its fiche, when there are one or two; the count from three.
export function UserOrganizations({
	user,
}: {
	user: Pick<UserRow, 'organizationCount' | 'organizations'>
}) {
	const { t } = useTranslation()
	if (user.organizationCount === 0) {
		return <span className="text-muted-foreground">{t('instanceAdmin.users.noOrganization')}</span>
	}
	if (user.organizations.length === 0) {
		return <span className="tabular-nums">{user.organizationCount}</span>
	}
	return (
		<ul className="flex max-w-56 flex-col gap-1">
			{user.organizations.map((organization) => (
				<li key={organization.id} className="flex min-w-0 items-center gap-2">
					<span aria-hidden className="flex shrink-0">
						<OrganizationAvatar tag={organization.tag} logoUrl={organization.logoUrl} size="sm" />
					</span>
					<Link
						to="/instance-admin/organizations/$organizationId"
						params={{ organizationId: organization.id }}
						title={organization.name}
						className="truncate text-foreground hover:underline"
					>
						{organization.name}
					</Link>
				</li>
			))}
		</ul>
	)
}
