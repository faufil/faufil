import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { Shield, ShieldOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { AdminPersonAvatar } from './admin-person'
import { formatAgo } from './admin-pills'
import { useManagerRoleDialog } from './manager-role-dialog'
import { UserBadges } from './user-columns'
import { DevicesCard, OperationsTable, OrganizationsTable } from './user-fiche-tables'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getUser']>

const routeApi = getRouteApi('/app-layout/instance-admin/users/$userId')
const key = 'instanceAdmin.users.detail'

// Mockup admin-07: Organisations, Operations, devices, last session.
// Opening it is audited fail-closed: `isError` and `data === null` differ.
export function InstanceUserDetailPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { userId } = routeApi.useParams()
	const { data, isLoading, isError, refetch } = useQuery(
		trpc.instanceAdmin.getUser.queryOptions({ userId }),
	)

	return (
		<section className="flex flex-col gap-4">
			<Link to="/instance-admin/users" className="w-fit text-sm text-primary">
				← {t(`${key}.back`)}
			</Link>
			{isLoading || isError || !data ? (
				<QueryState
					isLoading={isLoading}
					isError={isError}
					onRetry={() => void refetch()}
					isEmpty={!data}
					loadingLabel={t('instanceAdmin.users.loading')}
					errorLabel={t(`${key}.loadError`)}
					emptyLabel={t(`${key}.notFound`)}
				/>
			) : (
				<UserFiche user={data} />
			)}
		</section>
	)
}

function UserFiche({ user }: { user: Detail }) {
	const { t, i18n } = useTranslation()
	const managerRole = useManagerRoleDialog()
	const facts = [
		user.email,
		t(user.emailVerified ? `${key}.verified` : `${key}.unverified`),
		t(`${key}.createdOn`, { date: new Date(user.createdAt).toLocaleDateString(i18n.language) }),
		user.lastSessionAt
			? t(`${key}.lastSession`, { age: formatAgo(t, user.lastSessionAt) })
			: t(`${key}.noSession`),
	]

	return (
		<>
			<header className="flex flex-wrap items-center gap-4">
				<AdminPersonAvatar
					name={user.name}
					image={user.userImage}
					isAgent={user.isAgent}
					className="size-11 text-base"
				/>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<div className="flex flex-wrap items-center gap-2">
						<h2 className="truncate text-xl font-semibold">{user.name}</h2>
						<UserBadges user={user} withUnverified={false} />
					</div>
					<p className="text-sm text-muted-foreground">{facts.join(' · ')}</p>
				</div>
				{/* An Agent is never an Instance Manager. */}
				{!user.isAgent && (
					<Button
						variant="outline"
						onClick={() =>
							managerRole.open({
								userId: user.id,
								name: user.name,
								isInstanceManager: user.isInstanceManager,
							})
						}
					>
						{user.isInstanceManager ? <ShieldOff aria-hidden /> : <Shield aria-hidden />}
						{t(
							user.isInstanceManager
								? 'instanceAdmin.managers.revokeAction'
								: 'instanceAdmin.managers.grantAction',
						)}
					</Button>
				)}
			</header>

			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
				<div className="flex flex-col gap-4">
					<OrganizationsTable organizations={user.organizations} />
					<OperationsTable operations={user.operations} />
				</div>
				<div className="flex flex-col gap-2">
					<DevicesCard devices={user.devices} />
					<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
						<Shield className="size-3.5" aria-hidden />
						{t(`${key}.audited`)}
					</p>
				</div>
			</div>
			{managerRole.dialog}
		</>
	)
}
