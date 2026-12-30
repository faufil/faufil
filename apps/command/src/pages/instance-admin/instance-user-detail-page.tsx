import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { ChevronLeft, Shield, ShieldOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { type RouterOutputs, useTRPC } from '@/lib/trpc'

import { AdminPersonAvatar } from './admin-person'
import { useManagerRoleDialog } from './manager-role-dialog'
import { UserAccountCard } from './user-account-card'
import { UserBadges } from './user-columns'
import { DevicesCard, OperationsTable, OrganizationsTable } from './user-fiche-tables'

type Detail = NonNullable<RouterOutputs['instanceAdmin']['getUser']>

const routeApi = getRouteApi('/app-layout/instance-admin/users/$userId')
const key = 'instanceAdmin.users.detail'

// A person's fiche: on the left their Organisations then Operations, on the right their devices
// then their account.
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
			<Link
				to="/instance-admin/users"
				className="flex w-fit items-center gap-1 text-sm text-primary"
			>
				<ChevronLeft className="size-4" aria-hidden />
				{t(`${key}.back`)}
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
	const { t } = useTranslation()
	const managerRole = useManagerRoleDialog()

	return (
		<>
			<header className="flex flex-wrap items-center gap-4">
				<AdminPersonAvatar
					name={user.name}
					image={user.userImage}
					isAgent={user.isAgent}
					className="size-18 text-2xl"
				/>
				<div className="flex min-w-0 flex-1 flex-col gap-1">
					<div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
						<h1 className="font-heading min-w-0 truncate text-2xl font-semibold">{user.name}</h1>
						<UserBadges user={user} withUnverified={false} />
					</div>
					<p className="truncate text-sm text-muted-foreground">{user.email}</p>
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

			<div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
				<div className="flex min-w-0 flex-col gap-6">
					<OrganizationsTable organizations={user.organizations} />
					<OperationsTable operations={user.operations} />
				</div>
				<div className="flex flex-col gap-4">
					<DevicesCard devices={user.devices} />
					<UserAccountCard user={user} />
					<p className="flex items-start gap-1.5 text-xs text-muted-foreground">
						<Shield className="mt-px size-3.5 shrink-0" aria-hidden />
						{t(`${key}.audited`)}
					</p>
				</div>
			</div>
			{managerRole.dialog}
		</>
	)
}
