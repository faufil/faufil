import { Link } from '@tanstack/react-router'
import { IdCard, MoreHorizontal, Shield, ShieldCheck, ShieldOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type { DataTableColumn } from '@/components/data-table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { RouterOutputs } from '@/lib/trpc'

import { AdminPersonAvatar } from './admin-person'
import { formatAgo } from './admin-pills'
import type { ManagerRoleTarget } from './manager-role-dialog'
import { UserOrganizations } from './user-organizations-cell'

type Row = RouterOutputs['instanceAdmin']['listUsers']['rows'][number]
const key = 'instanceAdmin.users'

// The tags of a user. The fiche says whether the e-mail is verified in « Compte », so it leaves
// that one out.
export function UserBadges({
	user,
	withUnverified = true,
}: {
	user: Pick<Row, 'isInstanceManager' | 'isAgent' | 'emailVerified'>
	withUnverified?: boolean
}) {
	const { t } = useTranslation()
	return (
		<span className="flex flex-wrap gap-1.5">
			{user.isInstanceManager && (
				<Badge variant="outline" className="border-transparent bg-primary-50 text-primary-700">
					<ShieldCheck aria-hidden />
					{t(`${key}.managerBadge`)}
				</Badge>
			)}
			{user.isAgent && (
				<Badge variant="outline" className="border-transparent bg-muted text-foreground">
					{t(`${key}.agentBadge`)}
				</Badge>
			)}
			{withUnverified && !user.emailVerified && !user.isAgent && (
				<Badge variant="outline" className="border-transparent bg-warning/25 text-foreground">
					{t(`${key}.unverifiedBadge`)}
				</Badge>
			)}
		</span>
	)
}

// The columns of the Utilisateurs list: the tags sit next to the name, the e-mail under it.
export function useUserColumns(): DataTableColumn<Row>[] {
	const { t } = useTranslation()
	return [
		{
			key: 'name',
			header: t(`${key}.columns.name`),
			cell: (row) => (
				<span className="flex items-center gap-3">
					<AdminPersonAvatar name={row.name} image={row.userImage} isAgent={row.isAgent} />
					<span className="flex min-w-0 flex-col">
						<span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
							<Link
								to="/instance-admin/users/$userId"
								params={{ userId: row.id }}
								className="truncate font-medium text-foreground hover:underline"
							>
								{row.name}
							</Link>
							<UserBadges user={row} />
						</span>
						<span className="truncate text-xs text-muted-foreground">{row.email}</span>
					</span>
				</span>
			),
		},
		{
			key: 'organizations',
			header: t(`${key}.columns.organizations`),
			cell: (row) => <UserOrganizations user={row} />,
		},
		{
			key: 'lastSession',
			header: t(`${key}.columns.lastSession`),
			kind: 'number',
			cell: (row) => formatAgo(t, row.lastSessionAt, `${key}.never`),
		},
	]
}

export function UserMenu({
	row,
	onManagerRole,
}: {
	row: Row
	onManagerRole: (target: ManagerRoleTarget) => void
}) {
	const { t } = useTranslation()
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon-xs"
					aria-label={t(`${key}.menu.trigger`, { name: row.name })}
				>
					<MoreHorizontal />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuItem asChild>
					<Link to="/instance-admin/users/$userId" params={{ userId: row.id }}>
						<IdCard aria-hidden />
						{t(`${key}.menu.openFiche`)}
					</Link>
				</DropdownMenuItem>
				{/* An Agent is never an Instance Manager. */}
				{!row.isAgent && (
					<DropdownMenuItem
						onSelect={() =>
							onManagerRole({
								userId: row.id,
								name: row.name,
								isInstanceManager: row.isInstanceManager,
							})
						}
					>
						{row.isInstanceManager ? <ShieldOff aria-hidden /> : <Shield aria-hidden />}
						{t(
							row.isInstanceManager
								? 'instanceAdmin.managers.revokeAction'
								: 'instanceAdmin.managers.grantAction',
						)}
					</DropdownMenuItem>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	)
}
