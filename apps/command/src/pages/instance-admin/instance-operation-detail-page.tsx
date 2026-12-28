import { useQuery } from '@tanstack/react-query'
import { Link, getRouteApi } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { SectionHeader } from '@/components/section-header'
import { Badge } from '@/components/ui/badge'
import { useTRPC } from '@/lib/trpc'

import { MemberPerson } from './admin-person'

const routeApi = getRouteApi('/app-layout/instance-admin/operations/$operationId')

// An Operation's detail record: every participating Organization (owner
// flagged), every member with their Operation Role, and every Asset with its Organization.
// Not audited: a roster is structural metadata, unlike the full Journal read (its own route).
export function InstanceOperationDetailPage() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { operationId } = routeApi.useParams()
	const { data, isLoading, isError, refetch } = useQuery(
		trpc.instanceAdmin.getOperation.queryOptions({ operationId }),
	)

	return (
		<section className="flex flex-col gap-4">
			<Link
				to="/instance-admin/operations"
				className="w-fit text-sm text-muted-foreground hover:text-foreground"
			>
				{t('instanceAdmin.operations.detail.back')}
			</Link>

			{isLoading || isError || !data ? (
				<QueryState
					isLoading={isLoading}
					isError={isError}
					onRetry={() => void refetch()}
					isEmpty={!data}
					loadingLabel={t('instanceAdmin.operations.loading')}
					errorLabel={t('instanceAdmin.operations.detail.loadError')}
					emptyLabel={t('instanceAdmin.operations.detail.notFound')}
				/>
			) : (
				<>
					<div className="flex items-center justify-between gap-4">
						<SectionHeader title={data.name} level="section" />
						<Link
							to="/instance-admin/operations/$operationId/journal"
							params={{ operationId }}
							className="text-sm text-muted-foreground hover:text-foreground hover:underline"
						>
							{t('instanceAdmin.operations.detail.viewJournal')}
						</Link>
					</div>
					<dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:max-w-md">
						<dt className="text-muted-foreground">
							{t('instanceAdmin.operations.columns.status')}
						</dt>
						<dd>
							<Badge variant="secondary">{t(`operations.status.${data.status}`)}</Badge>
						</dd>
						<dt className="text-muted-foreground">{t('instanceAdmin.operations.columns.type')}</dt>
						<dd>{t(`instanceAdmin.operations.type.${data.operationType}`)}</dd>
					</dl>

					<section className="flex flex-col gap-2">
						<h3 className="text-sm font-medium">
							{t('instanceAdmin.operations.detail.organizations')}
						</h3>
						{data.organizations.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								{t('instanceAdmin.operations.detail.noOrganizations')}
							</p>
						) : (
							<ul className="flex flex-col divide-y rounded-lg border text-sm">
								{data.organizations.map((org) => (
									<li key={org.id} className="flex items-center justify-between gap-4 p-2">
										<span className="truncate">{org.name}</span>
										{org.isOwner && (
											<Badge variant="outline">{t('instanceAdmin.operations.detail.owner')}</Badge>
										)}
									</li>
								))}
							</ul>
						)}
					</section>

					<section className="flex flex-col gap-2">
						<h3 className="text-sm font-medium">{t('instanceAdmin.operations.detail.members')}</h3>
						{data.members.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								{t('instanceAdmin.operations.detail.noMembers')}
							</p>
						) : (
							<ul className="flex flex-col divide-y rounded-lg border text-sm">
								{data.members.map((member) => (
									<li key={member.userId} className="flex items-center justify-between gap-4 p-2">
										<MemberPerson member={member} />
										<Badge variant="outline">{t(`common.role.${member.role}`)}</Badge>
									</li>
								))}
							</ul>
						)}
					</section>

					<section className="flex flex-col gap-2">
						<h3 className="text-sm font-medium">{t('instanceAdmin.operations.detail.assets')}</h3>
						{data.assets.length === 0 ? (
							<p className="text-sm text-muted-foreground">
								{t('instanceAdmin.operations.detail.noAssets')}
							</p>
						) : (
							<ul className="flex flex-col divide-y rounded-lg border text-sm">
								{data.assets.map((asset) => (
									<li key={asset.id} className="flex items-center justify-between gap-4 p-2">
										<span className="truncate">{asset.name}</span>
										<span className="truncate text-muted-foreground">{asset.organizationName}</span>
									</li>
								))}
							</ul>
						)}
					</section>
				</>
			)}
		</section>
	)
}
