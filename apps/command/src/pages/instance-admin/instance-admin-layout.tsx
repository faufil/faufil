import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { Button } from '@/components/ui/button'
import { usePageLabel, useTitleContext } from '@/lib/document-title'
import { NAV_STRUCTURE, type NavTab, activeSubTab } from '@/lib/instance-admin-nav'
import { useTRPC } from '@/lib/trpc'
import { useSecondsSinceOverviewRefresh } from '@/lib/use-seconds-since-overview-refresh'
import { cn } from '@/lib/utils'

import { useInstanceAdminNavCounts } from './use-instance-admin-nav-counts'

// Shell of the "Administration d'instance" section (eight sections).
// Client-side guard: the route is only meaningful for Instance Managers, so it
// gates on the cheap `amInstanceManager` boolean and shows a not-authorized notice
// otherwise. Defence-in-depth for the UI only: every data procedure underneath still
// enforces `requireInstanceManager` server-side.
export function InstanceAdminLayout() {
	const { t } = useTranslation()
	const trpc = useTRPC()
	const { data, isLoading, isError, refetch } = useQuery(
		trpc.instanceAdmin.amInstanceManager.queryOptions(),
	)
	const pathname = useLocation({ select: (location) => location.pathname })
	const freshnessSeconds = useSecondsSinceOverviewRefresh()
	const activeTab = NAV_STRUCTURE.find((tab) => activeSubTab(tab, pathname))
	const isAllowed = data?.isInstanceManager === true
	const sectionLabel = activeTab && isAllowed ? t(activeTab.labelKey) : undefined
	// The Organisations tab's main action sits on its two lists only, not on an
	// Organisation's page (`/instance-admin/organizations/<id>`).
	const showInviteAction = activeTab?.key === 'organizations' && isOrganizationsListPath(pathname)

	// The browser tab names the section: « Organisations · Administration d'instance »,
	// once access is confirmed.
	usePageLabel(sectionLabel)
	useTitleContext(t('instanceAdmin.title'))

	if (isLoading) return null

	// A transport failure (network, 500) is not an access denial.
	if (isError || !isAllowed) {
		return (
			<div className="mx-auto w-full max-w-[1280px] p-4">
				<QueryState
					isError={isError}
					onRetry={() => void refetch()}
					isEmpty={!data?.isInstanceManager}
					errorLabel={t('instanceAdmin.loadError')}
					emptyLabel={t('instanceAdmin.notAuthorized')}
				/>
			</div>
		)
	}

	return (
		<div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 p-4">
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex flex-col gap-1">
					<h1 className="text-2xl font-semibold">{t('instanceAdmin.title')}</h1>
					<p className="text-sm text-muted-foreground">
						{t('instanceAdmin.subtitle', { seconds: freshnessSeconds })}
					</p>
				</div>
				{showInviteAction && (
					<Button asChild>
						<Link to="/instance-admin/organizations/invitations" search={{ create: true }}>
							<Plus />
							{t('instanceAdmin.organizations.inviteAction')}
						</Link>
					</Button>
				)}
			</header>

			<div className="flex flex-col gap-3">
				<nav aria-label={t('instanceAdmin.title')} className="flex gap-5 border-b text-sm">
					{NAV_STRUCTURE.map((tab) => {
						const isActive = tab === activeTab
						return (
							<Link
								key={tab.key}
								to={tab.subTabs[0].to}
								aria-current={isActive ? 'page' : undefined}
								className={cn(
									'-mb-px border-b-2 border-transparent pb-2 text-muted-foreground hover:text-foreground',
									isActive && 'border-primary font-medium text-foreground',
								)}
							>
								{t(tab.labelKey)}
							</Link>
						)
					})}
				</nav>

				{activeTab && activeTab.subTabs.length > 1 && (
					<SubTabs tab={activeTab} pathname={pathname} />
				)}
			</div>

			<Outlet />
		</div>
	)
}

function isOrganizationsListPath(pathname: string): boolean {
	const path = pathname.replace(/\/+$/, '')
	return (
		path === '/instance-admin/organizations' || path === '/instance-admin/organizations/invitations'
	)
}

function SubTabs({ tab, pathname }: { tab: NavTab; pathname: string }) {
	const { t } = useTranslation()
	const counts = useInstanceAdminNavCounts(tab)
	const active = activeSubTab(tab, pathname)

	return (
		<nav aria-label={t(tab.labelKey)} className="flex flex-wrap gap-2">
			{tab.subTabs.map((subTab) => {
				const isActive = subTab === active
				const Icon = 'icon' in subTab ? subTab.icon : undefined
				const count = 'countKey' in subTab ? counts[subTab.countKey] : undefined
				return (
					<Link
						key={subTab.to}
						to={subTab.to}
						aria-current={isActive ? 'page' : undefined}
						className={cn(
							'inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm text-foreground hover:bg-accent',
							isActive && 'border-transparent bg-secondary font-medium text-secondary-foreground',
						)}
					>
						{Icon && <Icon className="size-4" aria-hidden />}
						{t(subTab.labelKey)}
						{count !== undefined && ' '}
						{count !== undefined && <span className="tabular-nums">{count}</span>}
					</Link>
				)
			})}
		</nav>
	)
}
