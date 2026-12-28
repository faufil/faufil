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

import { AdminPersonAvatar, UserOrganizations } from './admin-person'
import { formatAgo } from './admin-pills'
import type { ManagerRoleTarget } from './manager-role-dialog'

type Row = RouterOutputs['instanceAdmin']['listUsers']['rows'][number]
const key = 'instanceAdmin.users'

// The badges of a user (mockups admin-06, admin-07).
// The fiche says « E-mail vérifié » or not in its header line, so it leaves that badge out.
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

// (mockup admin-06) — the columns of the Utilisateurs list.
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
						<Link
							to="/instance-admin/users/$userId"
							params={{ userId: row.id }}
							className="truncate font-medium text-foreground hover:underline"
						>
							{row.name}
						</Link>
						<span className="truncate text-xs text-muted-foreground">{row.email}</span>
					</span>
				</span>
			),
		},
		{
			key: 'badges',
			header: <span className="sr-only">{t(`${key}.columns.badges`)}</span>,
			cell: (row) => <UserBadges user={row} />,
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
