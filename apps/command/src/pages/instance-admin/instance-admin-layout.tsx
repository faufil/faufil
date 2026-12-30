import { useQuery } from '@tanstack/react-query'
import { Outlet, useLocation } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { QueryState } from '@/components/query-state'
import { usePageLabel, useTitleContext } from '@/lib/document-title'
import { activeNavEntry } from '@/lib/instance-admin-nav'
import { useTRPC } from '@/lib/trpc'
import { useCompactLayout } from '@/lib/use-compact-layout'
import { cn } from '@/lib/utils'

import { InstanceAdminPhoneMenu, InstanceAdminSidebar } from './instance-admin-menu'

// Shell of the "Administration d'instance": the menu on the left (behind a button
// on a phone), the page on the right. Each page writes its own `h1`.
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
	const compact = useCompactLayout()
	const activeEntry = activeNavEntry(pathname)
	const isAllowed = data?.isInstanceManager === true

	// The browser tab names the page: « Invitations · Administration d'instance »,
	// once access is confirmed.
	usePageLabel(activeEntry && isAllowed ? t(activeEntry.labelKey) : undefined)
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

	// One tree for both widths: crossing 768 px swaps the menu only, so the page and an
	// open dialog (a key shown once) stay mounted.
	return (
		<div className={cn('flex min-h-0 flex-1', compact && 'flex-col overflow-y-auto')}>
			{compact ? (
				<div className="px-4 pt-4">
					<InstanceAdminPhoneMenu />
				</div>
			) : (
				<InstanceAdminSidebar />
			)}
			<div
				className={cn(
					'flex min-w-0 flex-1 flex-col',
					compact ? 'px-4 pt-5 pb-8' : 'overflow-y-auto px-8 py-6',
				)}
			>
				<div className="flex w-full max-w-[1280px] flex-col gap-5">
					<Outlet />
				</div>
			</div>
		</div>
	)
}
